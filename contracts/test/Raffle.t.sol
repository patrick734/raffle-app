// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {Test} from "forge-std/Test.sol";
import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {RaffleFeeVault} from "../src/RaffleFeeVault.sol";
import {Raffle} from "../src/Raffle.sol";

contract Coin is ERC20 {
    address public creator;

    constructor(address creator_) ERC20("Coin", "COIN") {
        creator = creator_;
    }

    function mint(address to, uint256 amount) external {
        _mint(to, amount);
    }
}

contract RaffleTest is Test {
    RaffleFeeVault vault;
    Raffle raffle;
    Coin coin;
    address dev = makeAddr("dev");
    address host = makeAddr("host");
    bytes32 constant SECRET = keccak256("host secret");
    address[] fans;

    function setUp() public {
        vm.warp(1_800_000_000);
        vault = new RaffleFeeVault(address(this), makeAddr("treasury"));
        raffle = new Raffle(address(this), payable(address(vault)), 200, 5000); // 2% fee, half to the coin's creator
        coin = new Coin(dev);
        vm.deal(host, 100 ether);
        vm.deal(dev, 100 ether);
        for (uint256 i; i < 6; i++) {
            address f = makeAddr(string(abi.encode("fan", i)));
            fans.push(f);
            coin.mint(f, 100 ether);
        }
    }

    function _create(address who, uint8 winners, uint256 minHold) internal returns (uint256 id) {
        bytes32 c = raffle.commitOf(who, SECRET);
        vm.prank(who);
        id = raffle.create{value: 10 ether}(address(coin), minHold, winners, 1 days, c);
    }

    function _enterAll(uint256 id) internal {
        for (uint256 i; i < fans.length; i++) {
            vm.prank(fans[i]);
            raffle.enter(id, keccak256(abi.encode(i)));
        }
    }

    function test_fullRaffle_twoWinners() public {
        uint256 id = _create(host, 2, 50 ether);
        assertEq(raffle.owed(dev), 0.1 ether); // half of the 2% fee
        assertEq(address(vault).balance, 0.1 ether);
        assertEq(raffle.getRaffle(id).prize, 9.8 ether);
        _enterAll(id);
        assertEq(raffle.getRaffle(id).entrants, 6);
        // Can't draw before the end; then with the wrong secret; then properly.
        vm.expectRevert(Raffle.StillOpen.selector);
        raffle.draw(id, SECRET);
        vm.warp(block.timestamp + 1 days);
        vm.expectRevert(Raffle.BadSecret.selector);
        raffle.draw(id, keccak256("wrong"));
        raffle.draw(id, SECRET);
        address[] memory won = raffle.winnersOf(id);
        assertEq(won.length, 2);
        assertTrue(won[0] != won[1]);
        assertEq(uint8(raffle.getRaffle(id).state), uint8(Raffle.State.Drawn));
        // Winners claim (anyone can trigger it); losers can't.
        uint256 before = won[0].balance;
        raffle.claimShare(id, won[0]);
        assertEq(won[0].balance - before, 4.9 ether);
        vm.expectRevert(Raffle.NoShare.selector);
        raffle.claimShare(id, won[0]);
        address loser;
        for (uint256 i; i < fans.length; i++) if (fans[i] != won[0] && fans[i] != won[1]) loser = fans[i];
        vm.expectRevert(Raffle.NoShare.selector);
        raffle.claimShare(id, loser);
        raffle.claimShare(id, won[1]);
        assertEq(address(raffle).balance, 0.1 ether); // just the coin creator's fee share
        raffle.claim(dev);
        assertEq(dev.balance, 100.1 ether);
    }

    function test_entryRules() public {
        uint256 id = _create(host, 1, 50 ether);
        address poor = makeAddr("poor");
        coin.mint(poor, 10 ether);
        vm.prank(poor);
        vm.expectRevert(abi.encodeWithSelector(Raffle.HoldTooLow.selector, 50 ether));
        raffle.enter(id, 0);
        vm.prank(host);
        vm.expectRevert(Raffle.CreatorCantEnter.selector);
        raffle.enter(id, 0);
        vm.prank(fans[0]);
        raffle.enter(id, 0);
        vm.prank(fans[0]);
        vm.expectRevert(Raffle.AlreadyEntered.selector);
        raffle.enter(id, 0);
        vm.warp(block.timestamp + 1 days);
        vm.prank(fans[1]);
        vm.expectRevert(Raffle.Closed.selector);
        raffle.enter(id, 0);
        assertEq(raffle.rafflesEntered(fans[0])[0], id);
        assertEq(raffle.entrantsPage(id, 0, 10).length, 1);
    }

    function test_sellersAreSkippedAtTheDraw() public {
        uint256 id = _create(host, 1, 50 ether);
        _enterAll(id);
        // Everyone but fans[5] sells after entering.
        for (uint256 i; i < 5; i++) {
            vm.prank(fans[i]);
            coin.transfer(dev, 100 ether);
        }
        vm.warp(block.timestamp + 1 days);
        raffle.draw(id, SECRET);
        address[] memory won = raffle.winnersOf(id);
        assertEq(won.length, 1);
        assertEq(won[0], fans[5]);
    }

    function test_nobodyStillHolds_splitAmongEntrants() public {
        uint256 id = _create(host, 1, 50 ether);
        _enterAll(id);
        for (uint256 i; i < 6; i++) {
            vm.prank(fans[i]);
            coin.transfer(dev, 100 ether);
        }
        vm.warp(block.timestamp + 1 days);
        raffle.draw(id, SECRET);
        assertEq(uint8(raffle.getRaffle(id).state), uint8(Raffle.State.Split));
        raffle.claimShare(id, fans[3]);
        assertEq(fans[3].balance, uint256(9.8 ether) / 6);
    }

    function test_noReveal_splitsTheWholePrize() public {
        uint256 id = _create(host, 3, 1 ether);
        _enterAll(id);
        vm.warp(block.timestamp + 1 days + 1 hours);
        vm.expectRevert(Raffle.RevealNotOver.selector);
        raffle.split(id);
        vm.warp(block.timestamp + 2 days);
        // Too late to draw now.
        vm.expectRevert(Raffle.RevealOver.selector);
        raffle.draw(id, SECRET);
        raffle.split(id);
        for (uint256 i; i < 6; i++) raffle.claimShare(id, fans[i]);
        assertEq(fans[0].balance, uint256(9.8 ether) / 6);
        assertLt(address(raffle).balance, 0.1 ether + 10);
        vm.expectRevert(Raffle.NoShare.selector);
        raffle.claimShare(id, host);
    }

    function test_emptyRaffleIsRefunded_andOfficialFlag() public {
        uint256 id = _create(dev, 1, 1 ether); // made by the coin's creator: official
        assertTrue(raffle.getRaffle(id).official);
        assertFalse(raffle.getRaffle(_create2()).official);
        vm.expectRevert(Raffle.StillOpen.selector);
        raffle.refundEmpty(id);
        vm.warp(block.timestamp + 1 days);
        uint256 before = dev.balance;
        raffle.refundEmpty(id);
        assertEq(dev.balance - before, 9.8 ether);
        assertEq(uint8(raffle.getRaffle(id).state), uint8(Raffle.State.Refunded));
    }

    function _create2() internal returns (uint256 id) {
        bytes32 c = raffle.commitOf(host, keccak256("other"));
        vm.prank(host);
        id = raffle.create{value: 1 ether}(address(coin), 0, 1, 1 hours, c);
    }

    function test_validation() public {
        bytes32 c = raffle.commitOf(host, SECRET);
        vm.startPrank(host);
        vm.expectRevert(Raffle.BadRaffle.selector);
        raffle.create{value: 1 ether}(address(coin), 0, 0, 1 days, c);
        vm.expectRevert(Raffle.BadRaffle.selector);
        raffle.create{value: 1 ether}(address(coin), 0, 11, 1 days, c);
        vm.expectRevert(Raffle.BadRaffle.selector);
        raffle.create{value: 1 ether}(address(coin), 0, 1, 30 minutes, c);
        vm.expectRevert(Raffle.BadRaffle.selector);
        raffle.create{value: 1 ether}(makeAddr("eoa"), 0, 1, 1 days, c);
        vm.expectRevert(Raffle.BadRaffle.selector);
        raffle.create(address(coin), 0, 1, 1 days, c);
        raffle.create{value: 1 ether}(address(coin), 0, 1, 1 days, c);
        vm.expectRevert(Raffle.CommitUsed.selector);
        raffle.create{value: 1 ether}(address(coin), 0, 1, 1 days, c);
        vm.stopPrank();
        vm.expectRevert(Raffle.InvalidConfig.selector);
        raffle.setSettings(501, 0);
        vm.prank(host);
        vm.expectRevert();
        raffle.setSettings(0, 0);
    }

    /// Whoever enters and whenever the draw happens, the payouts never exceed the prize.
    function testFuzz_payoutsNeverExceedThePrize(uint8 winners, uint8 enterers, bytes32 secret) public {
        uint8 w = uint8(bound(winners, 1, 10));
        uint256 n = bound(enterers, 1, 6);
        bytes32 c = raffle.commitOf(host, secret);
        vm.prank(host);
        uint256 id = raffle.create{value: 10 ether}(address(coin), 1, w, 1 days, c);
        for (uint256 i; i < n; i++) {
            vm.prank(fans[i]);
            raffle.enter(id, bytes32(i));
        }
        vm.warp(block.timestamp + 1 days);
        raffle.draw(id, secret);
        address[] memory won = raffle.winnersOf(id);
        assertEq(won.length, w < n ? w : n);
        uint256 paid;
        for (uint256 i; i < won.length; i++) {
            uint256 b = won[i].balance;
            raffle.claimShare(id, won[i]);
            paid += won[i].balance - b;
        }
        assertLe(paid, 9.8 ether);
        assertGe(address(raffle).balance, raffle.owed(dev));
    }
}
