import Attendance from '../models/Attendance.js';

export const punchIn = async (req, res) => {
    try {
        const { latitude, longitude, accuracy } = req.body;

        // Validate GPS coordinates
        if (
            typeof latitude !== 'number' ||
            typeof longitude !== 'number' ||
            typeof accuracy !== 'number' ||
            latitude < -90 || latitude > 90 ||
            longitude < -180 || longitude > 180 ||
            accuracy < 0
        ) {
            return res.status(400).json({
                message: 'Valid GPS coordinates and accuracy are required'
            });
        }

        // Check if employee already has an active attendance record
        const activeAttendance = await Attendance.findOne({
            employee: req.userId,
            'punchOut.time': null
        });

        if (activeAttendance) {
            return res.status(400).json({
                message: 'You have already punched in. Please punch out first.'
            });
        }

        // Create attendance record using server time
        const attendance = await Attendance.create({
            employee: req.userId,
            punchIn: {
                time: new Date(),
                location: {
                    latitude,
                    longitude,
                    accuracy
                }
            }
        });

        res.status(201).json({
            message: 'Punch In successful!',
            attendance
        });

    } catch (error) {
        res.status(500).json({
            message: 'Punch In failed',
            error: error.message
        });
    }
};


export const punchOut = async (req, res) => {
    try {
        const { latitude, longitude, accuracy } = req.body;

        // Validate GPS coordinates
        if (
            typeof latitude !== 'number' ||
            typeof longitude !== 'number' ||
            typeof accuracy !== 'number' ||
            latitude < -90 || latitude > 90 ||
            longitude < -180 || longitude > 180 ||
            accuracy < 0
        ) {
            return res.status(400).json({
                message: 'Valid GPS coordinates and accuracy are required'
            });
        }

        // Find employee's active attendance
        const attendance = await Attendance.findOne({
            employee: req.userId,
            'punchOut.time': null
        });

        if (!attendance) {
            return res.status(400).json({
                message: 'You have not punched in yet'
            });
        }

        // Get current server time
        const punchOutTime = new Date();

        // Calculate working hours
        const punchInTime = new Date(attendance.punchIn.time);

        const difference =
            punchOutTime.getTime() - punchInTime.getTime();

        const totalWorkingHours =
            Number((difference / (1000 * 60 * 60)).toFixed(2));

        // Update attendance record
        attendance.punchOut = {
            time: punchOutTime,
            location: {
                latitude,
                longitude,
                accuracy
            }
        };

        attendance.totalWorkingHours = totalWorkingHours;
        attendance.status = 'Completed';

        await attendance.save();

        res.status(200).json({
            message: 'Punch Out successful!',
            attendance
        });

    } catch (error) {
        res.status(500).json({
            message: 'Punch Out failed',
            error: error.message
        });
    }
};


export const getAttendanceStatus = async (req, res) => {
    try {
        const activeAttendance = await Attendance.findOne({
            employee: req.userId,
            'punchOut.time': null
        });

        res.status(200).json({
            isPunchedIn: !!activeAttendance,
            attendance: activeAttendance
        });

    } catch (error) {
        res.status(500).json({
            message: 'Failed to fetch attendance status',
            error: error.message
        });
    }
};


export const getAttendanceHistory = async (req, res) => {
    try {
        const history = await Attendance.find({
            employee: req.userId
        })
            .sort({ 'punchIn.time': -1 })
            .select('-employee');

        res.status(200).json({
            message: 'Attendance history fetched successfully',
            totalRecords: history.length,
            history
        });

    } catch (error) {
        res.status(500).json({
            message: 'Failed to fetch attendance history',
            error: error.message
        });
    }
};
