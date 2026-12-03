// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {Ownable, Ownable2Step} from "@openzeppelin/contracts/access/Ownable2Step.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

/// @notice Montra coins expose the wallet that launched them.
interface ICreatorToken {
    function creator() external view returns (address);
}

/**
 * @title Raffle
 * @notice HYPE prize raffles for the holders of any coin launched on Montra.
 *
 *         1. Anyone (a team, a community) creates a raffle on a coin: the prize in HYPE, how many winners share it,
 *            the minimum holding to enter, how long entries stay open, and `commit = commitOf(creator, secret)` for a
 *            secret only they know.
 *         2. Holders enter for free while it's open (if they hold the minimum). Each entry mixes fresh randomness into
 *            the raffle's seed.
 *         3. After entries close, the creator reveals the secret (within REVEAL_WINDOW) and the winners are drawn from
 *            `keccak256(secret, seed)`. A drawn wallet must still hold the minimum or the draw moves on, so entering
 *            and then selling doesn't pay. Each winner can claim an equal share.
 *         4. If the creator doesn't reveal in time, anyone can switch the raffle to split mode and every entrant can
 *            claim an equal share of the whole prize, so withholding a draw never helps the creator.
 *
 *         The creator can't see the seed before entries close and entrants can't see the secret, so neither side can
 *         aim the draw; a creator who enters through other wallets could at most win its own prize back. Nothing is
 *         ever taken from entrants. A raffle with no entrants is refunded to its creator.
 *
 *         Creating a raffle pays `feeBps` of the HYPE sent (at most MAX_FEE_BPS); `creatorShareBps` of that goes to the
 *         coin's creator (claimable), the rest to the fee vault. The owner can change only the fee and that split.
 */
contract Raffle is Ownable2Step, ReentrancyGuard {
    uint256 public constant BPS = 10_000;
    uint16 public constant MAX_FEE_BPS = 500;
    uint256 public constant MIN_DURATION = 1 hours;
    uint256 public constant MAX_DURATION = 30 days;
    uint256 public constant REVEAL_WINDOW = 2 days;
    uint8 public constant MAX_WINNERS = 10;
    /// @notice How many picks a draw tries before giving up on finding more eligible winners.
    uint256 public constant MAX_TRIES = 40;

    enum State {
        None,
        Open,
        Drawn,
        Split,
        Refunded
    }

    struct Info {
        address coin;
        address creator;
        State state;
        bool official;
        uint8 winners;
        uint32 entrants;
        uint40 createdAt;
        uint40 endsAt;
        uint256 prize; // HYPE to the winners (after the fee)
        uint256 minHold;
        bytes32 commit;
        bytes32 seed;
        bytes32 secret; // set when drawn
    }

    address payable public immutable feeVault;
    uint16 public feeBps;
    uint16 public creatorShareBps;

    Info[] private _raffles;
    mapping(uint256 id => address[]) private _entrants;
    mapping(uint256 id => mapping(address => bool)) public entered;
    mapping(uint256 id => address[]) private _winners;
    mapping(uint256 id => mapping(address => bool)) public claimedShare;
    mapping(address coin => uint256[]) private _byCoin;
    mapping(address creator => uint256[]) private _byCreator;
    mapping(address wallet => uint256[]) private _enteredBy;
    mapping(bytes32 commit => bool) public commitUsed;
    /// @notice Coin creators' share of raffle fees, waiting to be claimed.
    mapping(address wallet => uint256) public owed;
    mapping(address wallet => uint256) public earned;

    event RaffleCreated(uint256 indexed id, address indexed coin, address indexed creator, uint256 prize, uint8 winners, uint256 minHold, uint40 endsAt);
    event Entered(uint256 indexed id, address indexed wallet, uint32 entrants);
    event Drawn(uint256 indexed id, bytes32 secret, address[] winners, uint256 share);
    event SplitStarted(uint256 indexed id, uint256 share);
    event Refunded(uint256 indexed id, uint256 amount);
    event ShareClaimed(uint256 indexed id, address indexed wallet, uint256 amount);
    event Claimed(address indexed wallet, uint256 amount);
    event SettingsSet(uint16 feeBps, uint16 creatorShareBps);

    error InvalidConfig();
    error BadRaffle();
    error CommitUsed();
    error NotOpen();
    error Closed();
    error StillOpen();
    error AlreadyEntered();
    error HoldTooLow(uint256 needed);
    error CreatorCantEnter();
    error BadSecret();
    error RevealOver();
    error RevealNotOver();
    error NoShare();
    error NothingOwed();
    error TransferFailed();

    constructor(address owner_, address payable feeVault_, uint16 feeBps_, uint16 creatorShareBps_) Ownable(owner_) {
        if (feeVault_ == address(0)) revert InvalidConfig();
        feeVault = feeVault_;
        _set(feeBps_, creatorShareBps_);
    }

    /// @notice The commitment for `creator`'s `secret`: post this when creating, reveal the secret to draw.
    function commitOf(address creator, bytes32 secret) public view returns (bytes32) {
        return keccak256(abi.encode(address(this), creator, secret));
    }

    // ---------------------------------------------------------------- raffles

    /// @notice Creates a raffle on `coin` with the HYPE sent as its prize (minus the fee).
    function create(address coin, uint256 minHold, uint8 winners, uint256 duration, bytes32 commit)
        external
        payable
        nonReentrant
        returns (uint256 id)
    {
        if (coin.code.length == 0 || msg.value == 0 || winners == 0 || winners > MAX_WINNERS) revert BadRaffle();
        if (duration < MIN_DURATION || duration > MAX_DURATION || commit == bytes32(0)) revert BadRaffle();
        if (commitUsed[commit]) revert CommitUsed();
        commitUsed[commit] = true;
        uint256 fee = (msg.value * feeBps) / BPS;
        address coinCreator = _creatorOf(coin);
        id = _raffles.length;
        _raffles.push(
            Info({
                coin: coin,
                creator: msg.sender,
                state: State.Open,
                official: coinCreator != address(0) && coinCreator == msg.sender,
                winners: winners,
                entrants: 0,
                createdAt: uint40(block.timestamp),
                endsAt: uint40(block.timestamp + duration),
                prize: msg.value - fee,
                minHold: minHold,
                commit: commit,
                seed: keccak256(abi.encode(address(this), id, commit)),
                secret: bytes32(0)
            })
        );
        _byCoin[coin].push(id);
        _byCreator[msg.sender].push(id);
        emit RaffleCreated(id, coin, msg.sender, msg.value - fee, winners, minHold, uint40(block.timestamp + duration));
        if (fee != 0) {
            uint256 cut;
            if (coinCreator != address(0)) {
                cut = (fee * creatorShareBps) / BPS;
                owed[coinCreator] += cut;
                earned[coinCreator] += cut;
            }
            if (fee - cut != 0) _send(feeVault, fee - cut);
        }
    }

    /// @notice Enters raffle `id` (free) while it's open, if you hold at least its minimum. `noise` is any random value.
    function enter(uint256 id, bytes32 noise) external {
        Info storage r = _raffles[id];
        if (r.state != State.Open) revert NotOpen();
        if (block.timestamp >= r.endsAt) revert Closed();
        if (msg.sender == r.creator) revert CreatorCantEnter();
        if (entered[id][msg.sender]) revert AlreadyEntered();
        if (_balanceOf(r.coin, msg.sender) < r.minHold) revert HoldTooLow(r.minHold);
        entered[id][msg.sender] = true;
        _entrants[id].push(msg.sender);
        _enteredBy[msg.sender].push(id);
        r.entrants += 1;
        r.seed = keccak256(abi.encode(r.seed, msg.sender, noise, blockhash(block.number - 1)));
        emit Entered(id, msg.sender, r.entrants);
    }

    /// @notice Draws the winners by revealing the creator's secret. Anyone holding the secret may call it, after entries
    ///         close and before the reveal window ends.
    function draw(uint256 id, bytes32 secret) external nonReentrant {
        Info storage r = _raffles[id];
        if (r.state != State.Open) revert NotOpen();
        if (block.timestamp < r.endsAt) revert StillOpen();
        if (block.timestamp > uint256(r.endsAt) + REVEAL_WINDOW) revert RevealOver();
        if (commitOf(r.creator, secret) != r.commit) revert BadSecret();
        r.secret = secret;
        if (r.entrants == 0) {
            _refund(id, r);
            return;
        }
        bytes32 rand = keccak256(abi.encode(secret, r.seed));
        address[] storage pool = _entrants[id];
        address[] storage won = _winners[id];
        uint256 n = pool.length;
        uint256 want = r.winners < n ? r.winners : n;
        for (uint256 t; t < MAX_TRIES && won.length < want; ++t) {
            address w = pool[uint256(keccak256(abi.encode(rand, t))) % n];
            if (_picked(won, w) || _balanceOf(r.coin, w) < r.minHold) continue;
            won.push(w);
        }
        if (won.length == 0) {
            // Nobody drawn still held the minimum: share it among everyone who entered.
            r.state = State.Split;
            emit SplitStarted(id, r.prize / n);
            return;
        }
        r.state = State.Drawn;
        emit Drawn(id, secret, won, r.prize / won.length);
    }

    /// @notice After the reveal window, if the creator never drew, switches the raffle to split mode (anyone may call):
    ///         every entrant can then claim an equal share. With no entrants, the prize goes back to the creator.
    function split(uint256 id) external nonReentrant {
        Info storage r = _raffles[id];
        if (r.state != State.Open) revert NotOpen();
        if (block.timestamp <= uint256(r.endsAt) + REVEAL_WINDOW) revert RevealNotOver();
        if (r.entrants == 0) {
            _refund(id, r);
            return;
        }
        r.state = State.Split;
        emit SplitStarted(id, r.prize / r.entrants);
    }

    /// @notice Refunds a raffle nobody entered, once entries have closed (anyone may call; it pays the creator).
    function refundEmpty(uint256 id) external nonReentrant {
        Info storage r = _raffles[id];
        if (r.state != State.Open) revert NotOpen();
        if (block.timestamp < r.endsAt) revert StillOpen();
        if (r.entrants != 0) revert BadRaffle();
        _refund(id, r);
    }

    /// @notice Pays `wallet` its share of raffle `id`: a winner's share once drawn, or an entrant's in split mode.
    ///         Anyone may call it; it always pays that wallet.
    function claimShare(uint256 id, address wallet) external nonReentrant returns (uint256 amount) {
        Info storage r = _raffles[id];
        if (claimedShare[id][wallet]) revert NoShare();
        if (r.state == State.Drawn) {
            address[] storage won = _winners[id];
            if (!_picked(won, wallet)) revert NoShare();
            amount = r.prize / won.length;
        } else if (r.state == State.Split) {
            if (!entered[id][wallet]) revert NoShare();
            amount = r.prize / r.entrants;
        } else {
            revert NoShare();
        }
        claimedShare[id][wallet] = true;
        _send(wallet, amount);
        emit ShareClaimed(id, wallet, amount);
    }

    /// @notice Sends a coin creator their share of raffle fees. Anyone may call it; it always pays that wallet.
    function claim(address wallet) external nonReentrant returns (uint256 amount) {
        amount = owed[wallet];
        if (amount == 0) revert NothingOwed();
        owed[wallet] = 0;
        _send(wallet, amount);
        emit Claimed(wallet, amount);
    }

    // ------------------------------------------------------------------ views

    function raffleCount() external view returns (uint256) {
        return _raffles.length;
    }

    function getRaffle(uint256 id) external view returns (Info memory) {
        return _raffles[id];
    }

    function getRaffles(uint256[] calldata ids) external view returns (Info[] memory out) {
        out = new Info[](ids.length);
        for (uint256 i; i < ids.length; ++i) {
            out[i] = _raffles[ids[i]];
        }
    }

    function rafflesForCoin(address coin) external view returns (uint256[] memory) {
        return _byCoin[coin];
    }

    function rafflesBy(address creator) external view returns (uint256[] memory) {
        return _byCreator[creator];
    }

    function rafflesEntered(address wallet) external view returns (uint256[] memory) {
        return _enteredBy[wallet];
    }

    function winnersOf(uint256 id) external view returns (address[] memory) {
        return _winners[id];
    }

    function entrantsPage(uint256 id, uint256 start, uint256 limit) external view returns (address[] memory out) {
        address[] storage list = _entrants[id];
        uint256 n = list.length;
        if (start >= n) return new address[](0);
        uint256 end = start + limit > n ? n : start + limit;
        out = new address[](end - start);
        for (uint256 i = start; i < end; ++i) {
            out[i - start] = list[i];
        }
    }

    function setSettings(uint16 feeBps_, uint16 creatorShareBps_) external onlyOwner {
        _set(feeBps_, creatorShareBps_);
    }

    // --------------------------------------------------------------- internal

    function _refund(uint256 id, Info storage r) private {
        r.state = State.Refunded;
        emit Refunded(id, r.prize);
        _send(r.creator, r.prize);
    }

    function _picked(address[] storage won, address w) private view returns (bool) {
        for (uint256 i; i < won.length; ++i) {
            if (won[i] == w) return true;
        }
        return false;
    }

    function _set(uint16 feeBps_, uint16 creatorShareBps_) private {
        if (feeBps_ > MAX_FEE_BPS || creatorShareBps_ > BPS) revert InvalidConfig();
        feeBps = feeBps_;
        creatorShareBps = creatorShareBps_;
        emit SettingsSet(feeBps_, creatorShareBps_);
    }

    function _balanceOf(address coin, address wallet) private view returns (uint256) {
        (bool ok, bytes memory data) = coin.staticcall(abi.encodeCall(IERC20.balanceOf, (wallet)));
        return ok && data.length >= 32 ? abi.decode(data, (uint256)) : 0;
    }

    function _creatorOf(address coin) private view returns (address) {
        try ICreatorToken(coin).creator() returns (address c) {
            return c;
        } catch {
            return address(0);
        }
    }

    function _send(address to, uint256 amount) private {
        (bool ok,) = to.call{value: amount}("");
        if (!ok) revert TransferFailed();
    }
}
