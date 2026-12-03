// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {Test} from "forge-std/Test.sol";
import {RaffleFeeVault} from "../src/RaffleFeeVault.sol";
import {Raffle} from "../src/Raffle.sol";

/// A raffle for real $ROOM holders on a fork of Elysium. Skipped unless ELYSIUM_RPC_URL is set.
///   ELYSIUM_RPC_URL=https://rpc.elysium.kinetiq.xyz forge test --match-contract RaffleFork -vv
contract RaffleForkTest is Test {
    address constant ROOM = 0x431387f7f22370553B15cC561cD325CFd0b70ac1;
    address constant ROOM_CREATOR = 0xB08Abe37b9Dd68cc6916061f05b8e75C4c5B5f31;

    function setUp() public {
        string memory url = vm.envOr("ELYSIUM_RPC_URL", string(""));
        if (bytes(url).length == 0) vm.skip(true);
        vm.createSelectFork(url);
    }

    function test_roomTeamRaffle() public {
        RaffleFeeVault vault = new RaffleFeeVault(address(this), address(this));
        Raffle raffle = new Raffle(address(this), payable(address(vault)), 200, 5000);
        vm.etch(ROOM_CREATOR, "");
        vm.deal(ROOM_CREATOR, 5 ether);
        bytes32 secret = keccak256("room team secret");
        bytes32 c = raffle.commitOf(ROOM_CREATOR, secret);
        vm.prank(ROOM_CREATOR);
        uint256 id = raffle.create{value: 2 ether}(ROOM, 1_000_000 ether, 2, 1 days, c);
        assertTrue(raffle.getRaffle(id).official);
        address[5] memory h;
        for (uint256 i; i < 5; i++) {
            h[i] = makeAddr(string(abi.encode("holder", i)));
            deal(ROOM, h[i], 2_000_000 ether);
            vm.prank(h[i]);
            raffle.enter(id, bytes32(i));
        }
        vm.warp(block.timestamp + 1 days);
        raffle.draw(id, secret);
        address[] memory won = raffle.winnersOf(id);
        assertEq(won.length, 2);
        raffle.claimShare(id, won[0]);
        raffle.claimShare(id, won[1]);
        emit log_named_decimal_uint("each winner got (HYPE)", won[0].balance, 18);
        assertEq(won[0].balance, 0.98 ether);
        // The team raffled its own coin, so it also earned half the 2% fee.
        assertEq(raffle.owed(ROOM_CREATOR), 0.02 ether);
    }
}
