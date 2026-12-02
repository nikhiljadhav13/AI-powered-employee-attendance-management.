import mongoose from 'mongoose';

const attendanceSchema = new mongoose.Schema(
    {
        employee: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
            required: true
        },

        punchIn: {
            time: {
                type: Date
            },
            location: {
                latitude: Number,
                longitude: Number,
                accuracy: Number
            }
        },

        punchOut: {
            time: {
                type: Date
            },
            location: {
                latitude: Number,
                longitude: Number,
                accuracy: Number
            }
        },

        totalWorkingHours: {
            type: Number,
            default: 0
        },

        activeSession: {
            type: Boolean,
            select: false
        },

        status: {
            type: String,
            enum: ['Present', 'Completed'],
            default: 'Present'
        }
    },
    { timestamps: true }
);

attendanceSchema.index(
    { employee: 1 },
    {
        unique: true,
        partialFilterExpression: { activeSession: true },
        name: 'one_active_attendance_per_employee'
    }
);

const Attendance = mongoose.model('Attendance', attendanceSchema);

export default Attendance;
