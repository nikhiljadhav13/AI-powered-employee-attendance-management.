
import User from '../models/User.js';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';

// Employee Registration
export const registerEmployee = async (req, res) => {
    try {
        const { name, email, password, employeeId } = req.body;

        // Check required fields
        if (!name || !email || !password || !employeeId) {
            return res.status(400).json({
                message: 'All fields are required'
            });
        }

        // Check existing employee
        const existingUser = await User.findOne({
            $or: [
                { email },
                { employeeId }
            ]
        });

        if (existingUser) {
            return res.status(409).json({
                message: 'Email or Employee ID already exists'
            });
        }

        // Hash password
        const hashedPassword = await bcrypt.hash(password, 10);

        // Create employee
        const newUser = await User.create({
            name,
            email,
            password: hashedPassword,
            employeeId
        });

        res.status(201).json({
            message: 'Employee registered successfully',
            employee: {
                id: newUser._id,
                name: newUser.name,
                email: newUser.email,
                employeeId: newUser.employeeId
            }
        });

    } catch (error) {
        res.status(500).json({
            message: 'Registration failed',
            error: error.message
        });
    }
};

// Employee Login
export const loginEmployee = async (req, res) => {
    try {
        const { email, password } = req.body;

        // Check required fields
        if (!email || !password) {
            return res.status(400).json({
                message: 'Email and password are required'
            });
        }

        // Find employee
        const user = await User.findOne({
            email: email.toLowerCase().trim()
        });

        if (!user) {
            return res.status(401).json({
                message: 'Invalid email or password'
            });
        }

        // Compare password
        const isPasswordValid = await bcrypt.compare(
            password,
            user.password
        );

        if (!isPasswordValid) {
            return res.status(401).json({
                message: 'Invalid email or password'
            });
        }

        // Generate JWT
        const token = jwt.sign(
            { id: user._id ,  role: user.role},
            process.env.JWT_SECRET,
            { expiresIn: '1d' }
        );

        // Send response
        res.status(200).json({
            message: 'Login successful',
            token,
            employee: {
                id: user._id,
                name: user.name,
                email: user.email,
                employeeId: user.employeeId,
                role: user.role
            }
        });

    } catch (error) {
        res.status(500).json({
            message: 'Login failed',
            error: error.message
        });
    }
};

