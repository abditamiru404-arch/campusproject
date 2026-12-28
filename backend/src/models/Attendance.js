import { DataTypes } from "sequelize";
import { sequelize } from "../config/db.js";

export const Attendance = sequelize.define(
  "Phase1Attendance",
  {
    attendance_id: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true,
    },
    enrollment_id: {
      type: DataTypes.INTEGER,
      allowNull: false,
    },
    session_date: {
      type: DataTypes.DATEONLY,
      allowNull: false,
    },
    status: {
      type: DataTypes.ENUM("present", "absent", "excused"),
      allowNull: false,
      defaultValue: "present",
    },
    remarks: {
      type: DataTypes.STRING(255),
      allowNull: true,
    },
  },
  {
    tableName: "sis_attendance",
    freezeTableName: true,
    timestamps: true,
    indexes: [
      { fields: ["status"] },
      { unique: true, fields: ["enrollment_id", "session_date"] },
    ],
  }
);
