const express = require('express');
const router = express.Router();
const payrollContractController = require('../controllers/payrollContractController');
const authService = require('../services/authService');

// Middleware to check authentication
const requireAuth = (req, res, next) => {
  const token = req.headers.authorization?.split(' ')[1];
  if (!token) {
    return res.status(401).json({ message: 'No token provided' });
  }

  try {
    const decoded = authService.verifyToken(token);
    req.user = decoded;
    next();
  } catch (error) {
    return res.status(401).json({ message: 'Invalid token' });
  }
};

// Middleware to check admin/HR role
const requireHR = (req, res, next) => {
  if (!req.user || (req.user.role_id !== '01926d2c-a8d1-7c3e-8f2a-1b3c4d5e6f7a' && req.user.role_id !== '01926d2c-a8d1-7c3e-8f2a-1b3c4d5e6f7b')) {
    return res.status(403).json({ message: 'HR/Admin access required' });
  }
  next();
};

// Employee Salary Management Routes
router.post('/salary/set', requireAuth, requireHR, async (req, res) => {
  try {
    const { employeeDid, baseSalary, kpiBonus, allowance, taxRate } = req.body;

    if (!employeeDid || baseSalary === undefined || kpiBonus === undefined || allowance === undefined || taxRate === undefined) {
      return res.status(400).json({ message: 'Missing required fields' });
    }

    const result = await payrollContractController.setEmployeeSalary(
      employeeDid,
      baseSalary,
      kpiBonus,
      allowance,
      taxRate,
      req.user.walletAddress
    );

    res.json({
      message: 'Employee salary set successfully',
      data: result
    });
  } catch (error) {
    console.error('Error setting employee salary:', error);
    res.status(500).json({ message: error.message });
  }
});

router.put('/salary/update', requireAuth, requireHR, async (req, res) => {
  try {
    const { employeeDid, baseSalary, kpiBonus, allowance, taxRate } = req.body;

    if (!employeeDid || baseSalary === undefined || kpiBonus === undefined || allowance === undefined || taxRate === undefined) {
      return res.status(400).json({ message: 'Missing required fields' });
    }

    const result = await payrollContractController.updateEmployeeSalary(
      employeeDid,
      baseSalary,
      kpiBonus,
      allowance,
      taxRate,
      req.user.walletAddress
    );

    res.json({
      message: 'Employee salary updated successfully',
      data: result
    });
  } catch (error) {
    console.error('Error updating employee salary:', error);
    res.status(500).json({ message: error.message });
  }
});

router.get('/salary/:employeeDid', requireAuth, async (req, res) => {
  try {
    const { employeeDid } = req.params;
    const salary = await payrollContractController.getEmployeeSalary(employeeDid);

    res.json({
      message: 'Employee salary retrieved successfully',
      data: salary
    });
  } catch (error) {
    console.error('Error getting employee salary:', error);
    res.status(500).json({ message: error.message });
  }
});

// Payroll Management Routes
router.post('/create', requireAuth, requireHR, async (req, res) => {
  try {
    const { employeeDid, period } = req.body;

    if (!employeeDid || !period) {
      return res.status(400).json({ message: 'Missing required fields' });
    }

    const result = await payrollContractController.createPayroll(
      employeeDid,
      period,
      req.user.walletAddress
    );

    res.json({
      message: 'Payroll created successfully with automatic KPI calculation',
      data: result
    });
  } catch (error) {
    console.error('Error creating payroll:', error);
    res.status(500).json({ message: error.message });
  }
});

router.post('/create-manual', requireAuth, requireHR, async (req, res) => {
  try {
    const { employeeDid, period, kpiScore } = req.body;

    if (!employeeDid || !period || kpiScore === undefined) {
      return res.status(400).json({ message: 'Missing required fields' });
    }

    const result = await payrollContractController.createPayrollManual(
      employeeDid,
      period,
      kpiScore,
      req.user.walletAddress
    );

    res.json({
      message: 'Payroll created successfully with manual KPI score',
      data: result
    });
  } catch (error) {
    console.error('Error creating payroll manually:', error);
    res.status(500).json({ message: error.message });
  }
});

router.post('/pay/:payrollId', requireAuth, requireHR, async (req, res) => {
  try {
    const { payrollId } = req.params;

    const result = await payrollContractController.payEmployee(
      payrollId,
      req.user.walletAddress
    );

    res.json({
      message: 'Employee paid successfully',
      data: result
    });
  } catch (error) {
    console.error('Error paying employee:', error);
    res.status(500).json({ message: error.message });
  }
});

router.get('/:payrollId', requireAuth, async (req, res) => {
  try {
    const { payrollId } = req.params;
    const payroll = await payrollContractController.getPayrollRecord(payrollId);

    res.json({
      message: 'Payroll record retrieved successfully',
      data: payroll
    });
  } catch (error) {
    console.error('Error getting payroll record:', error);
    res.status(500).json({ message: error.message });
  }
});

router.get('/employee/:employeeDid', requireAuth, async (req, res) => {
  try {
    const { employeeDid } = req.params;
    const payrolls = await payrollContractController.getEmployeePayrolls(employeeDid);

    res.json({
      message: 'Employee payrolls retrieved successfully',
      data: payrolls
    });
  } catch (error) {
    console.error('Error getting employee payrolls:', error);
    res.status(500).json({ message: error.message });
  }
});

router.get('/period/:period', requireAuth, requireHR, async (req, res) => {
  try {
    const { period } = req.params;
    const payrolls = await payrollContractController.getPeriodPayrolls(period);

    res.json({
      message: 'Period payrolls retrieved successfully',
      data: payrolls
    });
  } catch (error) {
    console.error('Error getting period payrolls:', error);
    res.status(500).json({ message: error.message });
  }
});

// Transaction Management Routes
router.get('/transactions/:employeeDid', requireAuth, async (req, res) => {
  try {
    const { employeeDid } = req.params;
    const transactions = await payrollContractController.getEmployeeTransactions(employeeDid);

    res.json({
      message: 'Employee transactions retrieved successfully',
      data: transactions
    });
  } catch (error) {
    console.error('Error getting employee transactions:', error);
    res.status(500).json({ message: error.message });
  }
});

// Contract Balance Routes
router.get('/balance/contract', requireAuth, requireHR, async (req, res) => {
  try {
    const balance = await payrollContractController.getContractBalance();

    res.json({
      message: 'Contract balance retrieved successfully',
      data: { balance }
    });
  } catch (error) {
    console.error('Error getting contract balance:', error);
    res.status(500).json({ message: error.message });
  }
});

router.get('/balance/summary', requireAuth, requireHR, async (req, res) => {
  try {
    const summary = await payrollContractController.getBalanceSummary();

    res.json({
      message: 'Balance summary retrieved successfully',
      data: summary
    });
  } catch (error) {
    console.error('Error getting balance summary:', error);
    res.status(500).json({ message: error.message });
  }
});

// Salary Calculation Route
router.post('/calculate-salary', requireAuth, async (req, res) => {
  try {
    const { employeeDid, kpiScore } = req.body;

    if (!employeeDid || kpiScore === undefined) {
      return res.status(400).json({ message: 'Missing required fields' });
    }

    const calculation = await payrollContractController.calculateNetSalary(employeeDid, kpiScore);

    res.json({
      message: 'Salary calculated successfully',
      data: calculation
    });
  } catch (error) {
    console.error('Error calculating salary:', error);
    res.status(500).json({ message: error.message });
  }
});

router.post('/calculate-salary-auto', requireAuth, async (req, res) => {
  try {
    const { employeeDid, period } = req.body;

    if (!employeeDid || !period) {
      return res.status(400).json({ message: 'Missing required fields' });
    }

    const calculation = await payrollContractController.calculateNetSalaryAuto(employeeDid, period);

    res.json({
      message: 'Salary calculated automatically with KPI data',
      data: calculation
    });
  } catch (error) {
    console.error('Error calculating salary automatically:', error);
    res.status(500).json({ message: error.message });
  }
});

// Deposit Funds Route
router.post('/deposit', requireAuth, requireHR, async (req, res) => {
  try {
    const { amount, tokenAddress } = req.body;

    if (!amount || amount <= 0) {
      return res.status(400).json({ message: 'Valid amount required' });
    }

    const result = await payrollContractController.depositFunds(
      amount,
      req.user.walletAddress,
      tokenAddress
    );

    res.json({
      message: 'Funds deposited successfully',
      data: result
    });
  } catch (error) {
    console.error('Error depositing funds:', error);
    res.status(500).json({ message: error.message });
  }
});

// Role Management Routes
router.post('/roles/grant-hr', requireAuth, requireHR, async (req, res) => {
  try {
    const { account } = req.body;

    if (!account) {
      return res.status(400).json({ message: 'Account address required' });
    }

    const result = await payrollContractController.grantHRRole(
      account,
      req.user.walletAddress
    );

    res.json({
      message: 'HR role granted successfully',
      data: result
    });
  } catch (error) {
    console.error('Error granting HR role:', error);
    res.status(500).json({ message: error.message });
  }
});

router.post('/roles/grant-employee', requireAuth, requireHR, async (req, res) => {
  try {
    const { account } = req.body;

    if (!account) {
      return res.status(400).json({ message: 'Account address required' });
    }

    const result = await payrollContractController.grantEmployeeRole(
      account,
      req.user.walletAddress
    );

    res.json({
      message: 'Employee role granted successfully',
      data: result
    });
  } catch (error) {
    console.error('Error granting employee role:', error);
    res.status(500).json({ message: error.message });
  }
});

router.post('/set-kpi-contract', requireAuth, requireHR, async (req, res) => {
  try {
    const { kpiContractAddress } = req.body;

    if (!kpiContractAddress) {
      return res.status(400).json({ message: 'KPI contract address required' });
    }

    const result = await payrollContractController.setKpiContract(
      kpiContractAddress,
      req.user.walletAddress
    );

    res.json({
      message: 'KPI contract address set successfully',
      data: result
    });
  } catch (error) {
    console.error('Error setting KPI contract:', error);
    res.status(500).json({ message: error.message });
  }
});

module.exports = router;
