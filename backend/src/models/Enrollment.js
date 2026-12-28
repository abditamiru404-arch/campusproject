import { DataTypes } from "sequelize";
import { sequelize } from "../config/db.js";

export const Enrollment = sequelize.define(
  "Phase1Enrollment",
  {
    enrollment_id: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true,
    },
    student_id: {
      type: DataTypes.INTEGER,
      allowNull: false,
    },
    section_id: {
      type: DataTypes.INTEGER,
      allowNull: false,
    },
    enrollment_status: {
      type: DataTypes.ENUM("pending", "enrolled", "dropped", "completed", "failed"),
      allowNull: false,
      defaultValue: "enrolled",
    },
    letter_grade: {
      type: DataTypes.STRING(5),
      allowNull: true,
    },
    grade_points: {
      type: DataTypes.DECIMAL(3, 2),
      allowNull: true,
      validate: { min: 0, max: 4 },
    },
    enrolled_at: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW,
    },
  },
  {
    tableName: "sis_enrollments",
    freezeTableName: true,
    timestamps: true,
    createdAt: "enrolled_at",
    updatedAt: "updated_at",
    indexes: [
      { fields: ["student_id"] },
      { fields: ["section_id"] },
      { fields: ["enrollment_status"] },
      { unique: true, fields: ["student_id", "section_id"] },
    ],
  }
);
