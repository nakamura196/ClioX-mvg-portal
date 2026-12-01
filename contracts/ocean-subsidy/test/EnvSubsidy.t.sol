// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.12;

import "forge-std/Test.sol";
import "ocean/subsidy/OPFSubsidyProvider.sol";
import "ocean/interfaces/ISubsidyModeConfig.sol";

interface IEscrowV3 {
    function deposit(address token, uint256 amount) external;
    function authorize(address token, address payee, uint256 maxLockedAmount, uint256 maxLockSeconds,
        uint256 maxLockCounts, uint256 expiryTimestamp) external;
    function createLock(uint256 jobId, address token, address payer, uint256 amount, uint256 expiry,
        uint256 jobType, address[] calldata subsidyProviders) external;
    function claimLock(uint256 jobId, address token, address payer, uint256 amount, bytes calldata proof,
        uint256 jobType, address[] calldata subsidyProviders) external;
    struct userFunds { uint256 available; uint256 locked; }
    function getUserFunds(address payer, address token) external view returns (userFunds memory);
}

/// Environment-level subsidy using only Ocean's parts: Ocean's Escrow on Sepolia
/// (0xB219..a4BF, contracts v3.2.0) and Ocean's own OPFSubsidyProvider, unchanged.
/// The node puts the environment into `jobType`; the provider pays a share of the
/// job only for the allowed jobType (the lower-carbon environment). No estimate is used.
contract EnvSubsidyTest is Test {
    IEscrowV3 constant ESCROW = IEscrowV3(0xB219578a03474dDE345AC50B93198E7bf3e2a4BF);
    address constant PLAY = 0xa497eDb2e5B86a223737C66002cb24896AC9c932;
    uint256 constant ENV_GREEN = 1; // place B
    uint256 constant ENV_OTHER = 2; // place A
    address payer = address(0xA11CE);
    address node = address(0xB0B);
    OPFSubsidyProvider provider;

    function setUp() public {
        vm.createSelectFork(vm.envOr("RPC", string("https://ethereum-sepolia-rpc.publicnode.com")));
        provider = new OPFSubsidyProvider();
        provider.setAuthorizedEscrow(address(ESCROW), true);
        provider.setSubsidyMode(ISubsidyModeConfig.SubsidyModeConfig.REFUND_ONLY);
        provider.setTokenLimits(PLAY, 2500, 0, 0, 0, true); // 25 % of the job, no period caps
        uint256[] memory types = new uint256[](1);
        types[0] = ENV_GREEN;
        provider.setAllowedJobTypes(types);
        deal(PLAY, address(provider), 100e6);
        deal(PLAY, payer, 10e6);
        vm.startPrank(payer);
        IERC20(PLAY).approve(address(ESCROW), 10e6);
        ESCROW.deposit(PLAY, 10e6);
        ESCROW.authorize(PLAY, node, 2e6, 3600, 10, 0);
        vm.stopPrank();
    }

    function _run(uint256 jobId, uint256 jobType) internal returns (uint256 back) {
        address[] memory list = new address[](1);
        list[0] = address(provider);
        uint256 before = ESCROW.getUserFunds(payer, PLAY).available;
        vm.startPrank(node);
        ESCROW.createLock(jobId, PLAY, payer, 1e6, 600, jobType, list);
        ESCROW.claimLock(jobId, PLAY, payer, 1e6, "", jobType, list);
        vm.stopPrank();
        uint256 afterFunds = ESCROW.getUserFunds(payer, PLAY).available;
        // payer paid 1 PLAY into the lock; what came back is the subsidy
        back = afterFunds + 1e6 - before;
    }

    function test_greenEnvironmentGetsQuarterBack() public {
        assertEq(_run(1, ENV_GREEN), 0.25e6);
    }

    function test_otherEnvironmentGetsNothing() public {
        assertEq(_run(2, ENV_OTHER), 0);
    }

    /// The gap: jobType is whatever the node sends. Nothing ties it to where the job ran.
    function test_nodeCanLabelAnyJobGreen() public {
        assertEq(_run(3, ENV_GREEN), 0.25e6);
    }
}
