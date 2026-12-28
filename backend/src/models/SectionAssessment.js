import { DataTypes } from "sequelize";
import { sequelize } from "../config/db.js";

export const SectionAssessment = sequelize.define(
  "Phase1SectionAssessment",
  {
    assessment_id: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true,
    },
    section_id: {
      type: DataTypes.INTEGER,
      allowNull: false,
    },
    title: {
      type: DataTypes.STRING(100),
      allowNull: false,
    },
    max_score: {
      type: DataTypes.DECIMAL(6, 2),
      allowNull: false,
      validate: { min: 0.01 },
    },
    weight_percentage: {
      type: DataTypes.DECIMAL(5, 2),
      allowNull: false,
      validate: { min: 0.01, max: 100 },
    },
    due_date: {
      type: DataTypes.DATEONLY,
      allowNull: true,
    },
  },
  {
    tableName: "sis_section_assessments",
    freezeTableName: true,
    timestamps: true,
    indexes: [
      { fields: ["section_id"] },
      { unique: true, fields: ["section_id", "title"] },
    ],
  }
);
