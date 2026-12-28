import { sequelize } from "../config/db.js";
import { DataTypes } from "sequelize";

export const CourseSection = sequelize.define(
  "CourseSection",
  {
    section_id: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true,
    },
    section_code: {
      type: DataTypes.STRING(10),
      allowNull: false,
    },
    subject_id: {
      type: DataTypes.STRING,
      allowNull: false,
    },
    semester_id: {
      type: DataTypes.INTEGER,
      allowNull: false,
    },
    faculty_id: {
      type: DataTypes.STRING,
      allowNull: false,
    },
    room: {
      type: DataTypes.STRING(50),
      allowNull: true,
    },
    schedule_summary: {
      type: DataTypes.STRING(100),
      allowNull: true,
    },
    capacity: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 50,
      validate: { min: 1 },
    },
    enrolled_count: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0,
      validate: { min: 0 },
    },
  },
  {
    tableName: "course_sections",
    freezeTableName: true,
    timestamps: true,
    indexes: [
      {
        unique: true,
        fields: ["subject_id", "semester_id", "section_code"],
      },
    ],
  }
);
