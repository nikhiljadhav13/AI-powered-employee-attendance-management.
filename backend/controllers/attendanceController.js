import Attendance from "../models/Attendance.js";

import {
    createPunchIn,
    createPunchOut,
    getEmployeeAttendanceStatus
} from "../services/attendanceService.js";

export const punchIn = async (req, res) => {
    try {
        const attendance = await createPunchIn(
            req.userId,
            req.body
        );

        res.status(201).json({
            message: "Punch In successful!",
            attendance
        });

    } catch (error) {
        res.status(error.statusCode || 500).json({
            message: "Punch In failed",
            error: error.message
        });
    }
};

export const punchOut = async (req, res) => {
    try {
        const attendance = await createPunchOut(
            req.userId,
            req.body
        );

        res.status(200).json({
            message: "Punch Out successful!",
            attendance
        });

    } catch (error) {
        res.status(error.statusCode || 500).json({
            message: "Punch Out failed",
            error: error.message
        });
    }
};

export const getAttendanceStatus = async (req, res) => {
    try {
        const activeAttendance =
            await getEmployeeAttendanceStatus(req.userId);

        res.status(200).json({
            isPunchedIn: !!activeAttendance,
            attendance: activeAttendance
        });

    } catch (error) {
        res.status(500).json({
            message: "Failed to fetch attendance status",
            error: error.message
        });
    }
};

export const getAttendanceHistory = async (req, res) => {
    try {
        const history = await Attendance.find({
            employee: req.userId
        })
            .sort({ "punchIn.time": -1 })
            .select("-employee");

        res.status(200).json({
            message: "Attendance history fetched successfully",
            totalRecords: history.length,
            history
        });

    } catch (error) {
        res.status(500).json({
            message: "Failed to fetch attendance history",
            error: error.message
        });
    }
};
