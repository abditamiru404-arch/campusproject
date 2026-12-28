import { sequelize } from "../config/db.js";
import { DataTypes } from "sequelize";

export const SectionAssessment = sequelize.define(
  "SectionAssessment",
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
      validate: { min: 1 },
    },
    weight_percentage: {
      type: DataTypes.DECIMAL(5, 2),
      allowNull: false,
      validate: { min: 0.01, max: 100 },
    },
    created_by_faculty_id: {
      type: DataTypes.STRING(50),
      allowNull: false,
    },
  },
  {
    tableName: "section_assessments",
    freezeTableName: true,
    timestamps: true,
    indexes: [
      { unique: true, fields: ["section_id", "title"] },
      { fields: ["section_id"] },
    ],
  }
);
