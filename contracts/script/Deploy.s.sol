// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {Script, console2} from "forge-std/Script.sol";
import {RaffleFeeVault} from "../src/RaffleFeeVault.sol";
import {Raffle} from "../src/Raffle.sol";

/**
 * Deploys Raffle on Elysium mainnet: the fee vault and the raffles. Creating a raffle pays FEE_BPS (2% by default) of
 * the prize; CREATOR_SHARE_BPS (50%) of that goes to the coin's creator.
 *
 *   forge script script/Deploy.s.sol --rpc-url <elysium rpc> --broadcast --account <keystore>
 */
contract Deploy is Script {
    function run() external returns (RaffleFeeVault vault, Raffle raffle) {
        if (block.chainid != 99901 && !vm.envOr("ALLOW_OTHER_CHAIN", false)) {
            revert("Not Elysium mainnet (chain 99901)");
        }
        vm.startBroadcast();
        address owner = vm.envOr("OWNER", msg.sender);
        address treasury = vm.envOr("TREASURY", owner);
        vault = new RaffleFeeVault(owner, treasury);
        raffle = new Raffle(owner, payable(address(vault)), uint16(vm.envOr("FEE_BPS", uint256(200))), uint16(vm.envOr("CREATOR_SHARE_BPS", uint256(5000))));
        vm.stopBroadcast();
        console2.log("RaffleFeeVault:", address(vault));
        console2.log("Raffle:        ", address(raffle));
        console2.log("Owner:", owner, "Treasury:", treasury);
        console2.log("Deployed at block (approx):", block.number);
    }
}
