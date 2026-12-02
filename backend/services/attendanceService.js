
import Attendance from "../models/Attendance.js";

// Validate GPS coordinates
const validateLocation = ({ latitude, longitude, accuracy }) => {
    if (
        typeof latitude !== "number" ||
        typeof longitude !== "number" ||
        typeof accuracy !== "number" ||
        !Number.isFinite(latitude) ||
        !Number.isFinite(longitude) ||
        !Number.isFinite(accuracy) ||
        latitude < -90 ||
        latitude > 90 ||
        longitude < -180 ||
        longitude > 180 ||
        accuracy < 0
    ) {
        const error = new Error(
            "Valid GPS coordinates and accuracy are required"
        );
        error.statusCode = 400;
        throw error;
    }
};

// Punch In service
export const createPunchIn = async (employeeId, location) => {
    validateLocation(location);

    const activeAttendance = await Attendance.findOne({
        employee: employeeId,
        "punchOut.time": null
    });

    if (activeAttendance) {
        const error = new Error(
            "You have already punched in. Please punch out first."
        );
        error.statusCode = 400;
        throw error;
    }

    const attendance = await Attendance.create({
        employee: employeeId,
        punchIn: {
            time: new Date(),
            location: {
                latitude: location.latitude,
                longitude: location.longitude,
                accuracy: location.accuracy
            }
        }
    });

    return attendance;
};

// Punch Out service
export const createPunchOut = async (employeeId, location) => {
    validateLocation(location);

    const attendance = await Attendance.findOne({
        employee: employeeId,
        "punchOut.time": null
    });

    if (!attendance) {
        const error = new Error("You have not punched in yet");
        error.statusCode = 400;
        throw error;
    }

    const punchOutTime = new Date();
    const punchInTime = new Date(attendance.punchIn.time);

    const difference =
        punchOutTime.getTime() - punchInTime.getTime();

    if (difference < 0) {
        const error = new Error("Invalid attendance time");
        error.statusCode = 400;
        throw error;
    }

    const totalWorkingHours = Number(
        (difference / (1000 * 60 * 60)).toFixed(2)
    );

    attendance.punchOut = {
        time: punchOutTime,
        location: {
            latitude: location.latitude,
            longitude: location.longitude,
            accuracy: location.accuracy
        }
    };

    attendance.totalWorkingHours = totalWorkingHours;
    attendance.status = "Completed";

    await attendance.save();

    return attendance;
};

// Get current attendance status
export const getEmployeeAttendanceStatus = async (employeeId) => {
    return await Attendance.findOne({
        employee: employeeId,
        "punchOut.time": null
    }).select("punchIn.time status");
};

// attendance history 


export const getEmployeeAttendanceHistory = async (employeeId) => {

    const history = await Attendance.find({
        employee: employeeId
    })
        .sort({ "punchIn.time": -1 })
        .select("-employee");

    return history;
};


// get attendace summary 

export const getTodayAttendanceSummary = async (employeeId) => {
    const now = new Date();

    const startOfDay = new Date(now);
    startOfDay.setHours(0, 0, 0, 0);

    const endOfDay = new Date(now);
    endOfDay.setHours(23, 59, 59, 999);

    const records = await Attendance.find({
        employee: employeeId,
        "punchIn.time": {
            $gte: startOfDay,
            $lte: endOfDay
        }
    }).sort({ "punchIn.time": 1 });

    let totalWorkingHours = 0;

    for (const record of records) {
        if (record.punchOut?.time) {
            totalWorkingHours += record.totalWorkingHours || 0;
        } else {
            const elapsed =
                (now.getTime() - new Date(record.punchIn.time).getTime()) /
                (1000 * 60 * 60);

            totalWorkingHours += elapsed;
        }
    }

    return {
        date: startOfDay.toISOString().split("T")[0],
        totalRecords: records.length,
        totalWorkingHours: Number(totalWorkingHours.toFixed(2)),
        records
    };
};