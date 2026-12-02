import Groq from "groq-sdk";

import {
  getAllEmployees,
  addEmployee,
  getAllAttendance,
  getAbsentEmployees,
} from "../services/adminService.js";

export const buildToolResponseMessage = (action, result) => {
  switch (action) {
    case "get_all_employees":
      return `Employees found: ${result.totalEmployees}.`;
    case "add_employee":
      return "Employee created successfully.";
    case "get_all_attendance":
      return `Attendance records found: ${result.totalRecords}.`;
    case "get_absent_employees":
      return `Absent employees found: ${result.totalAbsent}.`;
    default:
      throw new Error(`Unknown tool: ${action}`);
  }
};

export const chatWithAdminAI = async (req, res) => {
  try {
    const { message } = req.body;

    if (!message || typeof message !== "string" || !message.trim()) {
      return res.status(400).json({
        success: false,
        message: "Please provide a message",
      });
    }

    const groq = new Groq({
      apiKey: process.env.GROQ_API_KEY,
    });

    const tools = [
      {
        type: "function",
        function: {
          name: "get_all_employees",
          description:
            "Get the list of all registered employees. Use when the admin asks to see or list employees.",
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
          name: "add_employee",
          description:
            "Create a new employee account when the admin provides the employee's name, email, employee ID, and password.",
          parameters: {
            type: "object",
            properties: {
              name: {
                type: "string",
                description: "Employee full name",
              },
              email: {
                type: "string",
                description: "Employee email address",
              },
              employeeId: {
                type: "string",
                description: "Unique employee ID",
              },
              password: {
                type: "string",
                description: "Initial password for the employee",
              },
            },
            required: ["name", "email", "employeeId", "password"],
            additionalProperties: false,
          },
        },
      },

      {
        type: "function",
        function: {
          name: "get_all_attendance",
          description:
            "Get all employee attendance records. Use when admin asks to view attendance records.",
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
          name: "get_absent_employees",
          description:
            "Get employees who have not punched in today. Use when admin asks who is absent today.",
          parameters: {
            type: "object",
            properties: {},
            required: [],
            additionalProperties: false,
          },
        },
      },
    ];

    const response = await groq.chat.completions.create({
      model: "openai/gpt-oss-20b",
      messages: [
        {
          role: "system",
          content: `
                        You are an Admin AI Assistant for an Employee Management System.

                        If the admin asks to see or list employees,
                        use the get_all_employees tool.

                        Never invent employee information.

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
    const toolCall = assistantMessage.tool_calls?.[0];

    if (!toolCall) {
      return res.status(200).json({
        success: true,
        action: "chat",
        message: assistantMessage.content,
      });
    }

    const functionName = toolCall.function.name;
    let toolResult;

    switch (functionName) {
      case "get_all_employees": {
        const employees = await getAllEmployees();

        toolResult = {
          success: true,
          totalEmployees: employees.length,
          employees,
        };

        break;
      }

      case "add_employee": {
        const employeeData = JSON.parse(toolCall.function.arguments);

        const newEmployee = await addEmployee(employeeData);

        toolResult = {
          success: true,
          message: "Employee created successfully",
          employee: newEmployee,
        };

        break;
      }

      case "get_all_attendance": {
        const attendance = await getAllAttendance();

        toolResult = {
          success: true,
          totalRecords: attendance.length,
          attendance,
        };

        break;
      }

      case "get_absent_employees": {
        const absentEmployees = await getAbsentEmployees();

        toolResult = {
          success: true,
          totalAbsent: absentEmployees.length,
          employees: absentEmployees,
        };

        break;
      }

      default:
        throw new Error(`Unknown tool: ${functionName}`);
    }

    return res.status(200).json({
      success: true,
      action: functionName,
      toolResult,
      message: buildToolResponseMessage(functionName, toolResult),
    });
  } catch (error) {
    console.error("Admin AI Error:", error);

    return res.status(500).json({
      success: false,
      message: "Admin AI request failed",
      error: error.message,
    });
  }
};
