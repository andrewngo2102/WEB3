// SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;

import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/access/AccessControl.sol";
import "@openzeppelin/contracts/utils/Counters.sol";
import "@openzeppelin/contracts/utils/Strings.sol";
import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts/security/ReentrancyGuard.sol";

// Interface for KpiManagement contract
interface IKpiManagement {
    function getEmployeeKpiSummary(string memory employeeDid, string memory kyDanhGia)
        external view returns (uint256 totalScore, uint256 evaluationCount, string memory overallRanking);
}

contract PayrollManagement is Ownable, AccessControl, ReentrancyGuard {
    using Counters for Counters.Counter;
    Counters.Counter private _payrollIdCounter;
    Counters.Counter private _transactionIdCounter;

    bytes32 public constant ADMIN_ROLE = keccak256("ADMIN_ROLE");
    bytes32 public constant HR_ROLE = keccak256("HR_ROLE");
    bytes32 public constant EMPLOYEE_ROLE = keccak256("EMPLOYEE_ROLE");

    // ERC20 token for payroll (can be set to any ERC20 token)
    IERC20 public payrollToken;

    // KpiManagement contract address
    IKpiManagement public kpiContract;

    // Struct for Employee Salary Info
    struct EmployeeSalary {
        string employeeDid;
        uint256 baseSalary; // Monthly base salary in wei
        uint256 kpiBonus; // KPI bonus percentage (0-100)
        uint256 allowance; // Monthly allowance in wei
        uint256 taxRate; // Tax rate percentage (0-100)
        bool isActive;
        uint256 lastPaidDate;
        uint256 totalPaid;
    }

    // Struct for Payroll Record
    struct PayrollRecord {
        uint256 payrollId;
        string employeeDid;
        string period; // e.g., "2024-01"
        uint256 baseSalary;
        uint256 kpiBonus;
        uint256 allowance;
        uint256 taxAmount;
        uint256 netSalary;
        uint256 paidAmount;
        string status; // "Pending", "Paid", "Cancelled"
        uint256 createdAt;
        uint256 paidAt;
    }

    // Struct for Transaction Record
    struct TransactionRecord {
        uint256 transactionId;
        string employeeDid;
        uint256 amount;
        string transactionType; // "Salary", "Bonus", "Allowance", "Refund"
        string description;
        uint256 timestamp;
        bytes32 txHash;
    }

    // Mappings
    mapping(string => EmployeeSalary) public employeeSalaries; // employeeDid => EmployeeSalary
    mapping(uint256 => PayrollRecord) public payrollRecords; // payrollId => PayrollRecord
    mapping(string => uint256[]) public employeePayrolls; // employeeDid => payrollIds[]
    mapping(string => uint256[]) public periodPayrolls; // period => payrollIds[]
    mapping(uint256 => TransactionRecord) public transactions; // transactionId => TransactionRecord
    mapping(string => uint256[]) public employeeTransactions; // employeeDid => transactionIds[]

    // Contract balance tracking
    uint256 public totalDeposited;
    uint256 public totalPaid;
    uint256 public contractBalance;

    // Events
    event EmployeeSalarySet(string indexed employeeDid, uint256 baseSalary, uint256 kpiBonus);
    event PayrollCreated(uint256 indexed payrollId, string employeeDid, string period, uint256 netSalary);
    event PayrollPaid(uint256 indexed payrollId, string employeeDid, uint256 amount, bytes32 txHash);
    event PayrollCancelled(uint256 indexed payrollId, string employeeDid);
    event FundsDeposited(address indexed depositor, uint256 amount);
    event FundsWithdrawn(address indexed withdrawer, uint256 amount);
    event TokenSet(address indexed tokenAddress);
    event TransactionRecorded(uint256 indexed transactionId, string employeeDid, uint256 amount, string transactionType);
    event KpiContractSet(address indexed kpiContractAddress);

    constructor(address _payrollToken, address _kpiContract) {
        _grantRole(DEFAULT_ADMIN_ROLE, msg.sender);
        _grantRole(ADMIN_ROLE, msg.sender);
        _grantRole(HR_ROLE, msg.sender);

        if (_payrollToken != address(0)) {
            payrollToken = IERC20(_payrollToken);
            emit TokenSet(_payrollToken);
        }

        if (_kpiContract != address(0)) {
            kpiContract = IKpiManagement(_kpiContract);
            emit KpiContractSet(_kpiContract);
        }
    }

    /**
     * @dev Set payroll token (only owner)
     */
    function setPayrollToken(address _payrollToken) external onlyOwner {
        require(_payrollToken != address(0), "Invalid token address");
        payrollToken = IERC20(_payrollToken);
        emit TokenSet(_payrollToken);
    }

    /**
     * @dev Set KPI contract address (only owner)
     */
    function setKpiContract(address _kpiContract) external onlyOwner {
        require(_kpiContract != address(0), "Invalid KPI contract address");
        kpiContract = IKpiManagement(_kpiContract);
        emit KpiContractSet(_kpiContract);
    }

    /**
     * @dev Set employee salary information
     */
    function setEmployeeSalary(
        string memory employeeDid,
        uint256 baseSalary,
        uint256 kpiBonus,
        uint256 allowance,
        uint256 taxRate
    ) external onlyRole(HR_ROLE) {
        require(bytes(employeeDid).length > 0, "Employee DID cannot be empty");
        require(kpiBonus <= 100, "KPI bonus must be <= 100");
        require(taxRate <= 100, "Tax rate must be <= 100");

        employeeSalaries[employeeDid] = EmployeeSalary({
            employeeDid: employeeDid,
            baseSalary: baseSalary,
            kpiBonus: kpiBonus,
            allowance: allowance,
            taxRate: taxRate,
            isActive: true,
            lastPaidDate: 0,
            totalPaid: 0
        });

        emit EmployeeSalarySet(employeeDid, baseSalary, kpiBonus);
    }

    /**
     * @dev Update employee salary
     */
    function updateEmployeeSalary(
        string memory employeeDid,
        uint256 baseSalary,
        uint256 kpiBonus,
        uint256 allowance,
        uint256 taxRate
    ) external onlyRole(HR_ROLE) {
        require(employeeSalaries[employeeDid].isActive, "Employee salary not set");

        EmployeeSalary storage salary = employeeSalaries[employeeDid];
        salary.baseSalary = baseSalary;
        salary.kpiBonus = kpiBonus;
        salary.allowance = allowance;
        salary.taxRate = taxRate;

        emit EmployeeSalarySet(employeeDid, baseSalary, kpiBonus);
    }

    /**
     * @dev Deactivate employee salary
     */
    function deactivateEmployeeSalary(string memory employeeDid) external onlyRole(HR_ROLE) {
        require(employeeSalaries[employeeDid].isActive, "Employee salary not active");
        employeeSalaries[employeeDid].isActive = false;
    }

    /**
     * @dev Create payroll record for employee with automatic KPI calculation
     */
    function createPayroll(
        string memory employeeDid,
        string memory period
    ) external onlyRole(HR_ROLE) returns (uint256) {
        require(employeeSalaries[employeeDid].isActive, "Employee salary not active");
        require(address(kpiContract) != address(0), "KPI contract not set");

        EmployeeSalary storage salary = employeeSalaries[employeeDid];

        // Get KPI score from KPI contract
        (uint256 totalScore, uint256 evaluationCount, ) = kpiContract.getEmployeeKpiSummary(employeeDid, period);
        uint256 kpiScore = evaluationCount > 0 ? totalScore / evaluationCount : 0;
        require(kpiScore <= 100, "Invalid KPI score from contract");

        // Calculate salary components
        uint256 baseSalary = salary.baseSalary;
        uint256 kpiBonus = (baseSalary * salary.kpiBonus * kpiScore) / 10000; // (base * bonus% * kpi%) / 10000
        uint256 allowance = salary.allowance;
        uint256 grossSalary = baseSalary + kpiBonus + allowance;
        uint256 taxAmount = (grossSalary * salary.taxRate) / 100;
        uint256 netSalary = grossSalary - taxAmount;

        _payrollIdCounter.increment();
        uint256 payrollId = _payrollIdCounter.current();

        payrollRecords[payrollId] = PayrollRecord({
            payrollId: payrollId,
            employeeDid: employeeDid,
            period: period,
            baseSalary: baseSalary,
            kpiBonus: kpiBonus,
            allowance: allowance,
            taxAmount: taxAmount,
            netSalary: netSalary,
            paidAmount: 0,
            status: "Pending",
            createdAt: block.timestamp,
            paidAt: 0
        });

        // Update mappings
        employeePayrolls[employeeDid].push(payrollId);
        periodPayrolls[period].push(payrollId);

        emit PayrollCreated(payrollId, employeeDid, period, netSalary);
        return payrollId;
    }

    /**
     * @dev Create payroll record with manual KPI score (fallback)
     */
    function createPayrollManual(
        string memory employeeDid,
        string memory period,
        uint256 kpiScore
    ) external onlyRole(HR_ROLE) returns (uint256) {
        require(employeeSalaries[employeeDid].isActive, "Employee salary not active");
        require(kpiScore <= 100, "KPI score must be <= 100");

        EmployeeSalary storage salary = employeeSalaries[employeeDid];

        // Calculate salary components
        uint256 baseSalary = salary.baseSalary;
        uint256 kpiBonus = (baseSalary * salary.kpiBonus * kpiScore) / 10000; // (base * bonus% * kpi%) / 10000
        uint256 allowance = salary.allowance;
        uint256 grossSalary = baseSalary + kpiBonus + allowance;
        uint256 taxAmount = (grossSalary * salary.taxRate) / 100;
        uint256 netSalary = grossSalary - taxAmount;

        _payrollIdCounter.increment();
        uint256 payrollId = _payrollIdCounter.current();

        payrollRecords[payrollId] = PayrollRecord({
            payrollId: payrollId,
            employeeDid: employeeDid,
            period: period,
            baseSalary: baseSalary,
            kpiBonus: kpiBonus,
            allowance: allowance,
            taxAmount: taxAmount,
            netSalary: netSalary,
            paidAmount: 0,
            status: "Pending",
            createdAt: block.timestamp,
            paidAt: 0
        });

        // Update mappings
        employeePayrolls[employeeDid].push(payrollId);
        periodPayrolls[period].push(payrollId);

        emit PayrollCreated(payrollId, employeeDid, period, netSalary);
        return payrollId;
    }

    /**
     * @dev Pay employee salary
     */
    function payEmployee(uint256 payrollId) external onlyRole(HR_ROLE) nonReentrant {
        PayrollRecord storage payroll = payrollRecords[payrollId];
        require(payroll.payrollId != 0, "Payroll record does not exist");
        require(keccak256(bytes(payroll.status)) == keccak256(bytes("Pending")), "Payroll not pending");

        uint256 amount = payroll.netSalary;
        require(amount > 0, "Invalid payment amount");

        // Check contract balance
        if (address(payrollToken) != address(0)) {
            require(payrollToken.balanceOf(address(this)) >= amount, "Insufficient contract balance");
        } else {
            require(address(this).balance >= amount, "Insufficient ETH balance");
        }

        // Update payroll status
        payroll.status = "Paid";
        payroll.paidAmount = amount;
        payroll.paidAt = block.timestamp;

        // Update employee salary info
        EmployeeSalary storage salary = employeeSalaries[payroll.employeeDid];
        salary.lastPaidDate = block.timestamp;
        salary.totalPaid += amount;

        // Update contract balance tracking
        totalPaid += amount;
        contractBalance = address(payrollToken) != address(0) ?
            payrollToken.balanceOf(address(this)) : address(this).balance;

        // Transfer tokens/ETH
        bytes32 txHash;
        if (address(payrollToken) != address(0)) {
            // ERC20 transfer
            bool success = payrollToken.transfer(msg.sender, amount); // Transfer to caller (HR)
            require(success, "Token transfer failed");
            txHash = keccak256(abi.encodePacked(block.timestamp, payrollId, amount));
        } else {
            // ETH transfer
            payable(msg.sender).transfer(amount);
            txHash = keccak256(abi.encodePacked(block.timestamp, payrollId, amount));
        }

        // Record transaction
        _recordTransaction(payroll.employeeDid, amount, "Salary", string(abi.encodePacked("Payroll for period ", payroll.period)), txHash);

        emit PayrollPaid(payrollId, payroll.employeeDid, amount, txHash);
    }

    /**
     * @dev Cancel payroll
     */
    function cancelPayroll(uint256 payrollId) external onlyRole(HR_ROLE) {
        PayrollRecord storage payroll = payrollRecords[payrollId];
        require(payroll.payrollId != 0, "Payroll record does not exist");
        require(keccak256(bytes(payroll.status)) == keccak256(bytes("Pending")), "Payroll not pending");

        payroll.status = "Cancelled";
        emit PayrollCancelled(payrollId, payroll.employeeDid);
    }

    /**
     * @dev Deposit funds to contract
     */
    function depositFunds(uint256 amount) external payable {
        if (address(payrollToken) != address(0)) {
            require(payrollToken.transferFrom(msg.sender, address(this), amount), "Token transfer failed");
        } else {
            require(msg.value == amount, "ETH amount mismatch");
        }

        totalDeposited += amount;
        contractBalance += amount;

        emit FundsDeposited(msg.sender, amount);
    }

    /**
     * @dev Withdraw funds from contract (only owner)
     */
    function withdrawFunds(uint256 amount) external onlyOwner nonReentrant {
        require(amount <= contractBalance, "Insufficient contract balance");

        totalPaid += amount; // This maintains balance equation
        contractBalance -= amount;

        if (address(payrollToken) != address(0)) {
            require(payrollToken.transfer(owner(), amount), "Token transfer failed");
        } else {
            payable(owner()).transfer(amount);
        }

        emit FundsWithdrawn(owner(), amount);
    }

    /**
     * @dev Record transaction
     */
    function _recordTransaction(
        string memory employeeDid,
        uint256 amount,
        string memory transactionType,
        string memory description,
        bytes32 txHash
    ) internal {
        _transactionIdCounter.increment();
        uint256 transactionId = _transactionIdCounter.current();

        transactions[transactionId] = TransactionRecord({
            transactionId: transactionId,
            employeeDid: employeeDid,
            amount: amount,
            transactionType: transactionType,
            description: description,
            timestamp: block.timestamp,
            txHash: txHash
        });

        employeeTransactions[employeeDid].push(transactionId);

        emit TransactionRecorded(transactionId, employeeDid, amount, transactionType);
    }

    /**
     * @dev Get employee salary info
     */
    function getEmployeeSalary(string memory employeeDid) external view returns (EmployeeSalary memory) {
        require(employeeSalaries[employeeDid].isActive, "Employee salary not active");
        return employeeSalaries[employeeDid];
    }

    /**
     * @dev Get payroll record
     */
    function getPayrollRecord(uint256 payrollId) external view returns (PayrollRecord memory) {
        require(payrollRecords[payrollId].payrollId != 0, "Payroll record does not exist");
        return payrollRecords[payrollId];
    }

    /**
     * @dev Get employee payrolls
     */
    function getEmployeePayrolls(string memory employeeDid) external view returns (uint256[] memory) {
        return employeePayrolls[employeeDid];
    }

    /**
     * @dev Get period payrolls
     */
    function getPeriodPayrolls(string memory period) external view returns (uint256[] memory) {
        return periodPayrolls[period];
    }

    /**
     * @dev Get employee transactions
     */
    function getEmployeeTransactions(string memory employeeDid) external view returns (uint256[] memory) {
        return employeeTransactions[employeeDid];
    }

    /**
     * @dev Get transaction record
     */
    function getTransaction(uint256 transactionId) external view returns (TransactionRecord memory) {
        require(transactions[transactionId].transactionId != 0, "Transaction does not exist");
        return transactions[transactionId];
    }

    /**
     * @dev Calculate net salary for employee with automatic KPI
     */
    function calculateNetSalaryAuto(string memory employeeDid, string memory period) external view returns (
        uint256 baseSalary,
        uint256 kpiBonus,
        uint256 allowance,
        uint256 taxAmount,
        uint256 netSalary,
        uint256 kpiScore
    ) {
        require(employeeSalaries[employeeDid].isActive, "Employee salary not active");
        require(address(kpiContract) != address(0), "KPI contract not set");

        EmployeeSalary memory salary = employeeSalaries[employeeDid];

        // Get KPI score from KPI contract
        (uint256 totalScore, uint256 evaluationCount, ) = kpiContract.getEmployeeKpiSummary(employeeDid, period);
        kpiScore = evaluationCount > 0 ? totalScore / evaluationCount : 0;

        baseSalary = salary.baseSalary;
        kpiBonus = (baseSalary * salary.kpiBonus * kpiScore) / 10000;
        allowance = salary.allowance;
        uint256 grossSalary = baseSalary + kpiBonus + allowance;
        taxAmount = (grossSalary * salary.taxRate) / 100;
        netSalary = grossSalary - taxAmount;

        return (baseSalary, kpiBonus, allowance, taxAmount, netSalary, kpiScore);
    }

    /**
     * @dev Calculate net salary for employee
     */
    function calculateNetSalary(string memory employeeDid, uint256 kpiScore) external view returns (
        uint256 baseSalary,
        uint256 kpiBonus,
        uint256 allowance,
        uint256 taxAmount,
        uint256 netSalary
    ) {
        require(employeeSalaries[employeeDid].isActive, "Employee salary not active");
        require(kpiScore <= 100, "KPI score must be <= 100");

        EmployeeSalary memory salary = employeeSalaries[employeeDid];

        baseSalary = salary.baseSalary;
        kpiBonus = (baseSalary * salary.kpiBonus * kpiScore) / 10000;
        allowance = salary.allowance;
        uint256 grossSalary = baseSalary + kpiBonus + allowance;
        taxAmount = (grossSalary * salary.taxRate) / 100;
        netSalary = grossSalary - taxAmount;

        return (baseSalary, kpiBonus, allowance, taxAmount, netSalary);
    }

    /**
     * @dev Get contract balance
     */
    function getContractBalance() external view returns (uint256) {
        if (address(payrollToken) != address(0)) {
            return payrollToken.balanceOf(address(this));
        } else {
            return address(this).balance;
        }
    }

    /**
     * @dev Get total deposited vs paid (should always balance)
     */
    function getBalanceSummary() external view returns (
        uint256 _totalDeposited,
        uint256 _totalPaid,
        uint256 _contractBalance,
        bool isBalanced
    ) {
        uint256 currentBalance = this.getContractBalance();
        bool balanced = (totalDeposited == totalPaid + currentBalance);

        return (totalDeposited, totalPaid, currentBalance, balanced);
    }

    /**
     * @dev Grant roles
     */
    function grantHRRole(address account) external onlyRole(ADMIN_ROLE) {
        grantRole(HR_ROLE, account);
    }

    function grantEmployeeRole(address account) external onlyRole(ADMIN_ROLE) {
        grantRole(EMPLOYEE_ROLE, account);
    }

    // Fallback function to receive ETH
    receive() external payable {
        totalDeposited += msg.value;
        contractBalance += msg.value;
        emit FundsDeposited(msg.sender, msg.value);
    }
}
