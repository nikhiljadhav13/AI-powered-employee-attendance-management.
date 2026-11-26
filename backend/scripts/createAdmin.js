import dotenv from 'dotenv';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import User from '../models/User.js';

dotenv.config();

const createAdmin = async () => {
    try {
        await mongoose.connect(process.env.MONGO_URI);

        const existingAdmin = await User.findOne({
            email: process.env.ADMIN_EMAIL
        });

        if (existingAdmin) {
            console.log('Admin account already exists.');
            process.exit(0);
        }

        const hashedPassword = await bcrypt.hash(
            process.env.ADMIN_PASSWORD,
            10
        );

        const admin = await User.create({
            name: process.env.ADMIN_NAME,
            email: process.env.ADMIN_EMAIL,
            employeeId: process.env.ADMIN_EMPLOYEE_ID,
            password: hashedPassword,
            role: 'admin'
        });

        console.log('Admin created successfully!');
        console.log('Admin Email:', admin.email);

    } catch (error) {
        console.error('Error creating Admin:', error.message);
    } finally {
        await mongoose.disconnect();
    }
};

createAdmin();