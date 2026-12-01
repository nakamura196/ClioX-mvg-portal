// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.12;

import "forge-std/Script.sol";
import "ocean/subsidy/OPFSubsidyProvider.sol";
import "ocean/interfaces/ISubsidyModeConfig.sol";
import "../test/EnvSubsidy.t.sol";

interface IPlay { function faucet() external; function transfer(address, uint256) external returns (bool);
    function approve(address, uint256) external returns (bool); }

/// Sepolia trial, 2026-12-01: environment-level subsidy with Ocean's parts only.
/// - Operator (trial wallet; PLAY from the faucet beforehand, see run-trial.zsh) deploys Ocean's OPFSubsidyProvider unchanged, allows jobType 1
///   (the lower-carbon environment) at 25 %, funds it with 100 PLAY. It also stands in for the node
///   (payee), because the production node (Ocean Node 4.2.0) does not use the v3 escrow.
/// - Consumer (Tanaka) deposits 2 PLAY into Ocean's Escrow and authorizes the stand-in node.
/// - Two 1-PLAY jobs: jobType 1 (place B) and jobType 2 (place A). Only the first is subsidised.
contract EnvSubsidyTrial is Script {
    IEscrowV3 constant ESCROW = IEscrowV3(0xB219578a03474dDE345AC50B93198E7bf3e2a4BF);
    address constant PLAY = 0xa497eDb2e5B86a223737C66002cb24896AC9c932;

    function run() external {
        uint256 op = vm.envUint("OPERATOR_KEY");
        uint256 payerKey = vm.envUint("PAYER_KEY");
        address node = vm.addr(op);
        address payer = vm.addr(payerKey);

        vm.startBroadcast(op);
        OPFSubsidyProvider p = new OPFSubsidyProvider();
        p.setAuthorizedEscrow(address(ESCROW), true);
        p.setSubsidyMode(ISubsidyModeConfig.SubsidyModeConfig.REFUND_ONLY);
        p.setTokenLimits(PLAY, 2500, 0, 0, 0, true);
        uint256[] memory types = new uint256[](1);
        types[0] = 1;
        p.setAllowedJobTypes(types);
        IPlay(PLAY).transfer(address(p), 100e6);
        vm.stopBroadcast();

        vm.startBroadcast(payerKey);
        IPlay(PLAY).approve(address(ESCROW), 2e6);
        ESCROW.deposit(PLAY, 2e6);
        ESCROW.authorize(PLAY, node, 1e6, 3600, 5, 0);
        vm.stopBroadcast();

        address[] memory list = new address[](1);
        list[0] = address(p);
        uint256 j1 = uint256(keccak256("clio-x/env-subsidy-trial/2026-12-01/place-B"));
        uint256 j2 = uint256(keccak256("clio-x/env-subsidy-trial/2026-12-01/place-A"));
        vm.startBroadcast(op);
        ESCROW.createLock(j1, PLAY, payer, 1e6, 600, 1, list);
        ESCROW.claimLock(j1, PLAY, payer, 1e6, "", 1, list);
        ESCROW.createLock(j2, PLAY, payer, 1e6, 600, 2, list);
        ESCROW.claimLock(j2, PLAY, payer, 1e6, "", 2, list);
        vm.stopBroadcast();
        console.log("provider", address(p));
        console.log("payer available after", ESCROW.getUserFunds(payer, PLAY).available);
    }
}
