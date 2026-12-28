import { DataTypes } from "sequelize";
import { sequelize } from "../config/db.js";

export const TermAcademicSummary = sequelize.define(
  "Phase1TermAcademicSummary",
  {
    summary_id: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true,
    },
    student_id: {
      type: DataTypes.INTEGER,
      allowNull: false,
    },
    term_id: {
      type: DataTypes.INTEGER,
      allowNull: false,
    },
    registered_credits: {
      type: DataTypes.DECIMAL(5, 2),
      allowNull: false,
      defaultValue: 0,
      validate: { min: 0 },
    },
    earned_credits: {
      type: DataTypes.DECIMAL(5, 2),
      allowNull: false,
      defaultValue: 0,
      validate: { min: 0 },
    },
    semester_gpa: {
      type: DataTypes.DECIMAL(3, 2),
      allowNull: false,
      defaultValue: 0,
      validate: { min: 0, max: 4 },
    },
    cumulative_gpa: {
      type: DataTypes.DECIMAL(3, 2),
      allowNull: false,
      defaultValue: 0,
      validate: { min: 0, max: 4 },
    },
    academic_standing: {
      type: DataTypes.ENUM(
        "good_standing",
        "academic_warning",
        "probation",
        "dismissed",
        "dean_list"
      ),
      allowNull: false,
      defaultValue: "good_standing",
    },
  },
  {
    tableName: "sis_term_academic_summaries",
    freezeTableName: true,
    timestamps: true,
    indexes: [{ unique: true, fields: ["student_id", "term_id"] }],
  }
);
