import Groq from "groq-sdk";

import {
  createPunchIn,
  createPunchOut,
  getEmployeeAttendanceStatus,
  getEmployeeAttendanceHistory,
  getTodayAttendanceSummary,
} from "../services/attendanceService.js";

export const chatWithAI = async (req, res) => {
  if (!process.env.GROQ_API_KEY) {
    return res.status(500).json({
      success: false,
      message: "GROQ_API_KEY is missing from backend .env",
    });
  }

  try {
    const { message, latitude, longitude, accuracy } = req.body;

    if (!message || typeof message !== "string" || !message.trim()) {
      return res.status(400).json({
        success: false,
        message: "Please enter a message",
      });
    }

    const groq = new Groq({
      apiKey: process.env.GROQ_API_KEY,
    });

    // 1. Register AI tools
    const tools = [
      {
        type: "function",
        function: {
          name: "get_my_attendance_status",
          description:
            "Get the current attendance status of the logged-in employee.",
          parameters: {
            type: "object",
            properties: {},
            required: [],
            additionalProperties: false,
          },
        },
      },
      {
        type: "function",
        function: {
          name: "punch_in",
          description:
            "Punch in the logged-in employee when they explicitly request to start their workday.",
          parameters: {
            type: "object",
            properties: {},
            required: [],
            additionalProperties: false,
          },
        },
      },
      {
        type: "function",
        function: {
          name: "punch_out",
          description:
            "Punch out the logged-in employee when they explicitly request to end their workday.",
          parameters: {
            type: "object",
            properties: {},
            required: [],
            additionalProperties: false,
          },
        },
      },

      {
        type: "function",
        function: {
          name: "get_attendance_history",
          description:
            "Fetch the logged-in employee's previous attendance records. Use when the employee asks to see attendance history or previous punch-in and punch-out records.",
          parameters: {
            type: "object",
            properties: {},
            required: [],
            additionalProperties: false,
          },
        },
      },

      {
        type: "function",
        function: {
          name: "get_today_attendance_summary",
          description:
            "Get the logged-in employee's attendance summary for today, including total working hours and attendance records. Use when the employee asks about today's working hours or attendance.",
          parameters: {
            type: "object",
            properties: {},
            required: [],
            additionalProperties: false,
          },
        },
      },
    ];

    // 2. Ask Groq to understand the employee's message
    const response = await groq.chat.completions.create({
      model: "openai/gpt-oss-20b",

      messages: [
        {
          role: "system",
          content: `You are an assistant for an Employee Punch System.

                        You can:
                        1. Check current attendance.
                        2. Punch in employees.
                        3. Punch out employees.

                        When an employee explicitly requests an attendance action,
                        call the appropriate tool immediately.

                        Do not ask for confirmation.
                        Never claim an action succeeded unless the tool result confirms it.
                        Never invent attendance information.

                        Keep answers short, clear, friendly, and professional. Avoid unnecessary repetition. For longer answers, use helpful headings; use bullet points for multiple items and tables for structured comparisons or records. Use bold emphasis for important terms. Format responses directly with Markdown, but do not explain Markdown or show raw Markdown source unless asked.`,
        },
        {
          role: "user",
          content: message.trim(),
        },
      ],

      tools,
      tool_choice: "auto",
      parallel_tool_calls: false,
    });

    const assistantMessage = response.choices[0].message;
    const toolCalls = assistantMessage.tool_calls;

    // 3. No tool requested: normal AI conversation
    if (!toolCalls || toolCalls.length === 0) {
      return res.status(200).json({
        success: true,
        message: assistantMessage.content,
      });
    }

    // 4. Execute the requested tool
    const toolCall = toolCalls[0];
    const functionName = toolCall.function.name;

    let toolResult;

    const location = {
      latitude,
      longitude,
      accuracy,
    };

    try {
      switch (functionName) {
        case "get_my_attendance_status": {
          const attendance = await getEmployeeAttendanceStatus(req.userId);

          toolResult = attendance
            ? {
                success: true,
                isPunchedIn: true,
                punchInTime: attendance.punchIn.time,
              }
            : {
                success: true,
                isPunchedIn: false,
                message: "Employee has not punched in.",
              };

          break;
        }

        case "punch_in": {
          const attendance = await createPunchIn(req.userId, location);

          toolResult = {
            success: true,
            message: "Punch In successful!",
            punchInTime: attendance.punchIn.time,
          };

          break;
        }

        case "punch_out": {
          const attendance = await createPunchOut(req.userId, location);

          toolResult = {
            success: true,
            message: "Punch Out successful!",
            punchOutTime: attendance.punchOut.time,
            totalWorkingHours: attendance.totalWorkingHours,
          };

          break;
        }

        case "get_attendance_history": {
          const history = await getEmployeeAttendanceHistory(req.userId);

          toolResult = {
            success: true,
            totalRecords: history.length,
            history: history.map((record) => ({
              punchInTime: record.punchIn?.time || null,
              punchOutTime: record.punchOut?.time || null,
              totalWorkingHours: record.totalWorkingHours ?? null,
              status: record.status,
            })),
          };

          break;
        }

        case "get_today_attendance_summary": {
          const summary = await getTodayAttendanceSummary(req.userId);

          toolResult = {
            success: true,
            date: summary.date,
            totalRecords: summary.totalRecords,
            totalWorkingHours: summary.totalWorkingHours,
          };

          break;
        }
        
        default:
          return res.status(400).json({
            success: false,
            message: "Unknown AI function requested",
          });
      }
    } catch (toolError) {
      toolResult = {
        success: false,
        message: toolError.message,
      };
    }

    // 5. Send tool result back to Groq
    const finalResponse = await groq.chat.completions.create({
      model: "openai/gpt-oss-20b",

      messages: [
        {
          role: "system",
          content:
            `You are an Employee Punch System assistant. Explain the tool result clearly. If success is false, tell the employee the operation failed. Never claim an unsuccessful operation succeeded.

            Keep answers short, clear, friendly, and professional. Avoid unnecessary repetition. For longer answers, use helpful headings; use bullet points for multiple items and tables for structured comparisons or records. Use bold emphasis for important terms. Format responses directly with Markdown, but do not explain Markdown or show raw Markdown source unless asked.`,
        },
        {
          role: "user",
          content: message.trim(),
        },
        assistantMessage,
        {
          role: "tool",
          tool_call_id: toolCall.id,
          content: JSON.stringify(toolResult),
        },
      ],
    });

    // 6. Return final response
    return res.status(200).json({
      success: true,
      action: functionName,
      toolResult,
      message: finalResponse.choices[0].message.content,
    });
  } catch (error) {
    console.error("Groq Chat Error:", error);

    if (error.status === 429) {
      return res.status(503).json({
        success: false,
        message: "AI usage limit reached. Please try again later.",
      });
    }

    return res.status(500).json({
      success: false,
      message: "AI chatbot failed to process your request.",
    });
  }
};
