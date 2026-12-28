import { DataTypes } from "sequelize";
import { sequelize } from "../config/db.js";

export const Student = sequelize.define(
  "Phase1Student",
  {
    student_id: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true,
    },
    user_id: {
      type: DataTypes.INTEGER,
      allowNull: false,
      unique: true,
    },
    department_id: {
      type: DataTypes.INTEGER,
      allowNull: false,
    },
    admission_year_id: {
      type: DataTypes.INTEGER,
      allowNull: false,
    },
    student_number: {
      type: DataTypes.STRING(40),
      allowNull: false,
      unique: true,
    },
    current_year_level: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 1,
      validate: { min: 1, max: 7 },
    },
    current_semester_number: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 1,
      validate: { min: 1, max: 14 },
    },
    enrollment_status: {
      type: DataTypes.ENUM("active", "probation", "suspended", "withdrawn", "graduated"),
      allowNull: false,
      defaultValue: "active",
    },
  },
  {
    tableName: "sis_students",
    freezeTableName: true,
    timestamps: true,
    indexes: [
      { fields: ["department_id"] },
      { fields: ["admission_year_id"] },
      { fields: ["enrollment_status"] },
    ],
  }
);
