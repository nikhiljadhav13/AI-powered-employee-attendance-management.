
import User from '../models/User.js';
import bcrypt from 'bcryptjs';
import Attendance from '../models/Attendance.js';


export const createEmployee = async (req, res) => {
    try {
        const { name, email, employeeId, password } = req.body;

        // Check required fields
        if (!name || !email || !employeeId || !password) {
            return res.status(400).json({
                message: 'All fields are required'
            });
        }

        // Check if email already exists
        const existingEmail = await User.findOne({ email });

        if (existingEmail) {
            return res.status(409).json({
                message: 'Email already exists'
            });
        }

        // Check if employee ID already exists
        const existingEmployeeId = await User.findOne({ employeeId });

        if (existingEmployeeId) {
            return res.status(409).json({
                message: 'Employee ID already exists'
            });
        }

        // Hash employee password
        const hashedPassword = await bcrypt.hash(password, 10);

        // Create employee
        const employee = await User.create({
            name,
            email,
            employeeId,
            password: hashedPassword,
            role: 'employee'
        });

        res.status(201).json({
            message: 'Employee created successfully',
            employee: {
                id: employee._id,
                name: employee.name,
                email: employee.email,
                employeeId: employee.employeeId,
                role: employee.role
            }
        });

    } catch (error) {
        res.status(500).json({
            message: 'Failed to create employee',
            error: error.message
        });
    }
};


export const getMonthlyAttendance = async (req, res) => {
    try {
        const { month } = req.query;

        // Validate month format: YYYY-MM
        if (!month || !/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
            return res.status(400).json({
                message: 'Please provide month in YYYY-MM format'
            });
        }

        // Calculate start and end dates
        const startDate = new Date(`${month}-01T00:00:00.000Z`);

        const endDate = new Date(startDate);
        endDate.setUTCMonth(endDate.getUTCMonth() + 1);

        // Fetch attendance records for selected month
        const records = await Attendance.find({
            'punchIn.time': {
                $gte: startDate,
                $lt: endDate
            }
        })
            .populate('employee', 'name email employeeId')
            .sort({ 'punchIn.time': -1 });

        res.status(200).json({
            month,
            totalRecords: records.length,
            records
        });

    } catch (error) {
        res.status(500).json({
            message: 'Failed to fetch monthly attendance',
            error: error.message
        });
    }
};


export const getAllEmployees = async (req, res) => {
    try {
        // Fetch all employees, excluding admins
        const employees = await User.find({ role: 'employee' })
            .select('-password')
            .sort({ createdAt: -1 });

        res.status(200).json({
            success: true,
            totalEmployees: employees.length,
            employees
        });

    } catch (error) {
        res.status(500).json({
            success: false,
            message: 'Failed to fetch employees',
            error: error.message
        });
    }
};

