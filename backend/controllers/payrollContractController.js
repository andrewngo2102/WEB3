const Web3 = require('web3');
const config = require('../config/web3');
const PayrollManagement = require('../contracts/PayrollManagement.json');

class PayrollContractController {
  constructor() {
    this.web3 = new Web3(config.provider);
    this.contract = new this.web3.eth.Contract(
      PayrollManagement.abi,
      config.contracts.payrollManagement
    );
  }

  // Employee Salary Management
  async setEmployeeSalary(employeeDid, baseSalary, kpiBonus, allowance, taxRate, fromAddress) {
    try {
      const gasEstimate = await this.contract.methods
        .setEmployeeSalary(employeeDid, baseSalary, kpiBonus, allowance, taxRate)
        .estimateGas({ from: fromAddress });

      const tx = await this.contract.methods
        .setEmployeeSalary(employeeDid, baseSalary, kpiBonus, allowance, taxRate)
        .send({
          from: fromAddress,
          gas: Math.ceil(gasEstimate * 1.1)
        });

      return {
        success: true,
        transactionHash: tx.transactionHash,
        employeeDid,
        baseSalary,
        kpiBonus,
        allowance,
        taxRate
      };
    } catch (error) {
      console.error('Error setting employee salary:', error);
      throw new Error(`Failed to set employee salary: ${error.message}`);
    }
  }

  async updateEmployeeSalary(employeeDid, baseSalary, kpiBonus, allowance, taxRate, fromAddress) {
    try {
      const gasEstimate = await this.contract.methods
        .updateEmployeeSalary(employeeDid, baseSalary, kpiBonus, allowance, taxRate)
        .estimateGas({ from: fromAddress });

      const tx = await this.contract.methods
        .updateEmployeeSalary(employeeDid, baseSalary, kpiBonus, allowance, taxRate)
        .send({
          from: fromAddress,
          gas: Math.ceil(gasEstimate * 1.1)
        });

      return {
        success: true,
        transactionHash: tx.transactionHash,
        employeeDid,
        baseSalary,
        kpiBonus,
        allowance,
        taxRate
      };
    } catch (error) {
      console.error('Error updating employee salary:', error);
      throw new Error(`Failed to update employee salary: ${error.message}`);
    }
  }

  async getEmployeeSalary(employeeDid) {
    try {
      const salary = await this.contract.methods.getEmployeeSalary(employeeDid).call();
      return {
        employeeDid: salary.employeeDid,
        baseSalary: salary.baseSalary,
        kpiBonus: salary.kpiBonus,
        allowance: salary.allowance,
        taxRate: salary.taxRate,
        isActive: salary.isActive,
        lastPaidDate: salary.lastPaidDate,
        totalPaid: salary.totalPaid
      };
    } catch (error) {
      console.error('Error getting employee salary:', error);
      throw new Error(`Failed to get employee salary: ${error.message}`);
    }
  }

  // Payroll Management
  async createPayroll(employeeDid, period, fromAddress) {
    try {
      const gasEstimate = await this.contract.methods
        .createPayroll(employeeDid, period)
        .estimateGas({ from: fromAddress });

      const tx = await this.contract.methods
        .createPayroll(employeeDid, period)
        .send({
          from: fromAddress,
          gas: Math.ceil(gasEstimate * 1.1)
        });

      // Get the created payroll ID from transaction logs
      const payrollId = tx.events?.PayrollCreated?.returnValues?.payrollId;

      return {
        success: true,
        transactionHash: tx.transactionHash,
        payrollId,
        employeeDid,
        period
      };
    } catch (error) {
      console.error('Error creating payroll:', error);
      throw new Error(`Failed to create payroll: ${error.message}`);
    }
  }

  async createPayrollManual(employeeDid, period, kpiScore, fromAddress) {
    try {
      const gasEstimate = await this.contract.methods
        .createPayrollManual(employeeDid, period, kpiScore)
        .estimateGas({ from: fromAddress });

      const tx = await this.contract.methods
        .createPayrollManual(employeeDid, period, kpiScore)
        .send({
          from: fromAddress,
          gas: Math.ceil(gasEstimate * 1.1)
        });

      // Get the created payroll ID from transaction logs
      const payrollId = tx.events?.PayrollCreated?.returnValues?.payrollId;

      return {
        success: true,
        transactionHash: tx.transactionHash,
        payrollId,
        employeeDid,
        period,
        kpiScore
      };
    } catch (error) {
      console.error('Error creating payroll manually:', error);
      throw new Error(`Failed to create payroll manually: ${error.message}`);
    }
  }

  async payEmployee(payrollId, fromAddress) {
    try {
      const gasEstimate = await this.contract.methods
        .payEmployee(payrollId)
        .estimateGas({ from: fromAddress });

      const tx = await this.contract.methods
        .payEmployee(payrollId)
        .send({
          from: fromAddress,
          gas: Math.ceil(gasEstimate * 1.1)
        });

      return {
        success: true,
        transactionHash: tx.transactionHash,
        payrollId,
        paidAmount: tx.events?.PayrollPaid?.returnValues?.amount
      };
    } catch (error) {
      console.error('Error paying employee:', error);
      throw new Error(`Failed to pay employee: ${error.message}`);
    }
  }

  async getPayrollRecord(payrollId) {
    try {
      const payroll = await this.contract.methods.getPayrollRecord(payrollId).call();
      return {
        payrollId: payroll.payrollId,
        employeeDid: payroll.employeeDid,
        period: payroll.period,
        baseSalary: payroll.baseSalary,
        kpiBonus: payroll.kpiBonus,
        allowance: payroll.allowance,
        taxAmount: payroll.taxAmount,
        netSalary: payroll.netSalary,
        paidAmount: payroll.paidAmount,
        status: payroll.status,
        createdAt: payroll.createdAt,
        paidAt: payroll.paidAt
      };
    } catch (error) {
      console.error('Error getting payroll record:', error);
      throw new Error(`Failed to get payroll record: ${error.message}`);
    }
  }

  async getEmployeePayrolls(employeeDid) {
    try {
      const payrollIds = await this.contract.methods.getEmployeePayrolls(employeeDid).call();
      const payrolls = [];

      for (const id of payrollIds) {
        try {
          const payroll = await this.getPayrollRecord(id);
          payrolls.push(payroll);
        } catch (error) {
          console.warn(`Failed to get payroll ${id}:`, error);
        }
      }

      return payrolls;
    } catch (error) {
      console.error('Error getting employee payrolls:', error);
      throw new Error(`Failed to get employee payrolls: ${error.message}`);
    }
  }

  async getPeriodPayrolls(period) {
    try {
      const payrollIds = await this.contract.methods.getPeriodPayrolls(period).call();
      const payrolls = [];

      for (const id of payrollIds) {
        try {
          const payroll = await this.getPayrollRecord(id);
          payrolls.push(payroll);
        } catch (error) {
          console.warn(`Failed to get payroll ${id}:`, error);
        }
      }

      return payrolls;
    } catch (error) {
      console.error('Error getting period payrolls:', error);
      throw new Error(`Failed to get period payrolls: ${error.message}`);
    }
  }

  // Transaction Management
  async getEmployeeTransactions(employeeDid) {
    try {
      const transactionIds = await this.contract.methods.getEmployeeTransactions(employeeDid).call();
      const transactions = [];

      for (const id of transactionIds) {
        try {
          const tx = await this.contract.methods.getTransaction(id).call();
          transactions.push({
            transactionId: tx.transactionId,
            employeeDid: tx.employeeDid,
            amount: tx.amount,
            transactionType: tx.transactionType,
            description: tx.description,
            timestamp: tx.timestamp,
            txHash: tx.txHash
          });
        } catch (error) {
          console.warn(`Failed to get transaction ${id}:`, error);
        }
      }

      return transactions;
    } catch (error) {
      console.error('Error getting employee transactions:', error);
      throw new Error(`Failed to get employee transactions: ${error.message}`);
    }
  }

  // Contract Balance Management
  async getContractBalance() {
    try {
      const balance = await this.contract.methods.getContractBalance().call();
      return balance;
    } catch (error) {
      console.error('Error getting contract balance:', error);
      throw new Error(`Failed to get contract balance: ${error.message}`);
    }
  }

  async getBalanceSummary() {
    try {
      const summary = await this.contract.methods.getBalanceSummary().call();
      return {
        totalDeposited: summary._totalDeposited,
        totalPaid: summary._totalPaid,
        contractBalance: summary._contractBalance,
        isBalanced: summary.isBalanced
      };
    } catch (error) {
      console.error('Error getting balance summary:', error);
      throw new Error(`Failed to get balance summary: ${error.message}`);
    }
  }

  async calculateNetSalary(employeeDid, kpiScore) {
    try {
      const calculation = await this.contract.methods.calculateNetSalary(employeeDid, kpiScore).call();
      return {
        baseSalary: calculation.baseSalary,
        kpiBonus: calculation.kpiBonus,
        allowance: calculation.allowance,
        taxAmount: calculation.taxAmount,
        netSalary: calculation.netSalary
      };
    } catch (error) {
      console.error('Error calculating net salary:', error);
      throw new Error(`Failed to calculate net salary: ${error.message}`);
    }
  }

  async calculateNetSalaryAuto(employeeDid, period) {
    try {
      const calculation = await this.contract.methods.calculateNetSalaryAuto(employeeDid, period).call();
      return {
        baseSalary: calculation.baseSalary,
        kpiBonus: calculation.kpiBonus,
        allowance: calculation.allowance,
        taxAmount: calculation.taxAmount,
        netSalary: calculation.netSalary,
        kpiScore: calculation.kpiScore
      };
    } catch (error) {
      console.error('Error calculating net salary automatically:', error);
      throw new Error(`Failed to calculate net salary automatically: ${error.message}`);
    }
  }

  // Deposit/Withdraw Funds
  async depositFunds(amount, fromAddress, tokenAddress = null) {
    try {
      let tx;
      if (tokenAddress) {
        // ERC20 deposit - would need approval first
        tx = await this.contract.methods.depositFunds(amount).send({
          from: fromAddress,
          gas: 200000
        });
      } else {
        // ETH deposit
        tx = await this.contract.methods.depositFunds(amount).send({
          from: fromAddress,
          value: amount,
          gas: 200000
        });
      }

      return {
        success: true,
        transactionHash: tx.transactionHash,
        amount
      };
    } catch (error) {
      console.error('Error depositing funds:', error);
      throw new Error(`Failed to deposit funds: ${error.message}`);
    }
  }

  // Role Management
  async grantHRRole(account, fromAddress) {
    try {
      const gasEstimate = await this.contract.methods
        .grantHRRole(account)
        .estimateGas({ from: fromAddress });

      const tx = await this.contract.methods
        .grantHRRole(account)
        .send({
          from: fromAddress,
          gas: Math.ceil(gasEstimate * 1.1)
        });

      return {
        success: true,
        transactionHash: tx.transactionHash,
        account
      };
    } catch (error) {
      console.error('Error granting HR role:', error);
      throw new Error(`Failed to grant HR role: ${error.message}`);
    }
  }

  async grantEmployeeRole(account, fromAddress) {
    try {
      const gasEstimate = await this.contract.methods
        .grantEmployeeRole(account)
        .estimateGas({ from: fromAddress });

      const tx = await this.contract.methods
        .grantEmployeeRole(account)
        .send({
          from: fromAddress,
          gas: Math.ceil(gasEstimate * 1.1)
        });

      return {
        success: true,
        transactionHash: tx.transactionHash,
        account
      };
    } catch (error) {
      console.error('Error granting employee role:', error);
      throw new Error(`Failed to grant employee role: ${error.message}`);
    }
  }

  async setKpiContract(kpiContractAddress, fromAddress) {
    try {
      const gasEstimate = await this.contract.methods
        .setKpiContract(kpiContractAddress)
        .estimateGas({ from: fromAddress });

      const tx = await this.contract.methods
        .setKpiContract(kpiContractAddress)
        .send({
          from: fromAddress,
          gas: Math.ceil(gasEstimate * 1.1)
        });

      return {
        success: true,
        transactionHash: tx.transactionHash,
        kpiContractAddress
      };
    } catch (error) {
      console.error('Error setting KPI contract:', error);
      throw new Error(`Failed to set KPI contract: ${error.message}`);
    }
  }
}

module.exports = new PayrollContractController();
