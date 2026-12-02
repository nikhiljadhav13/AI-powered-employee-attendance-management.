import User from "../models/User.js";
import Attendance from "../models/Attendance.js";
import bcrypt from "bcryptjs";

export const getAllEmployees = async () => {
    const employees = await User.find({ role: "employee" })
        .select("-password")
        .sort({ createdAt: -1 });

    return employees;
};

export const addEmployee = async (employeeObject) => {
    const { name, email, employeeId, password } = employeeObject;

    // Check if email already exists
    const existingEmail = await User.findOne({ email });

    if (existingEmail) {
        throw new Error("Email already registered");
    }

    // Check if employee ID already exists
    const existingEmployeeId = await User.findOne({ employeeId });

    if (existingEmployeeId) {
        throw new Error("Employee ID already exists");
    }

    // Hash password
    const hashedPassword = await bcrypt.hash(password, 10);

    // Create employee
    const employee = await User.create({
        name,
        email,
        employeeId,
        password: hashedPassword,
        role: "employee"
    });

    // Remove password from returned data
    const employeeData = employee.toObject();
    delete employeeData.password;

    return employeeData;
};

export const getAllAttendance = async () => {
    const attendance = await Attendance.find()
        .populate("employee", "name email employeeId")
        .sort({ createdAt: -1 });

    return attendance;
};

export const getAbsentEmployees = async () => {
    // Get today's date range
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);

    const endOfDay = new Date();
    endOfDay.setHours(23, 59, 59, 999);

    // Get all employees
    const employees = await User.find({ role: "employee" })
        .select("-password");

    // Get employees who punched in today
    const attendanceRecords = await Attendance.find({
        createdAt: {
            $gte: startOfDay,
            $lte: endOfDay
        },
        "punchIn.time": { $exists: true, $ne: null }
    }).select("employee");

    const presentEmployeeIds = attendanceRecords.map(record =>
        record.employee.toString()
    );

    // Find employees who haven't punched in today
    const absentEmployees = employees.filter(employee =>
        !presentEmployeeIds.includes(employee._id.toString())
    );

    return absentEmployees;
};