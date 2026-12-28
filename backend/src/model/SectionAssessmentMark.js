import { sequelize } from "../config/db.js";
import { DataTypes } from "sequelize";

export const SectionAssessmentMark = sequelize.define(
  "SectionAssessmentMark",
  {
    mark_id: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true,
    },
    assessment_id: {
      type: DataTypes.INTEGER,
      allowNull: false,
    },
    enrollment_id: {
      type: DataTypes.INTEGER,
      allowNull: false,
    },
    score: {
      type: DataTypes.DECIMAL(6, 2),
      allowNull: false,
      validate: { min: 0 },
    },
    remarks: {
      type: DataTypes.STRING(255),
      allowNull: true,
    },
  },
  {
    tableName: "section_assessment_marks",
    freezeTableName: true,
    timestamps: true,
    indexes: [
      { unique: true, fields: ["assessment_id", "enrollment_id"] },
      { fields: ["enrollment_id"] },
    ],
  }
);
