import { DataTypes } from "sequelize";
import { sequelize } from "../config/db.js";

export const AcademicTerm = sequelize.define(
  "Phase1AcademicTerm",
  {
    term_id: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true,
    },
    academic_year_id: {
      type: DataTypes.INTEGER,
      allowNull: false,
    },
    term_name: {
      type: DataTypes.STRING(50),
      allowNull: false,
    },
    term_number: {
      type: DataTypes.INTEGER,
      allowNull: false,
      validate: { min: 1, max: 4 },
    },
    start_date: {
      type: DataTypes.DATEONLY,
      allowNull: false,
    },
    end_date: {
      type: DataTypes.DATEONLY,
      allowNull: false,
    },
    registration_open: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
    },
    is_active: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
    },
    status: {
      type: DataTypes.ENUM("upcoming", "active", "closed"),
      allowNull: false,
      defaultValue: "upcoming",
    },
  },
  {
    tableName: "sis_academic_terms",
    freezeTableName: true,
    timestamps: true,
    indexes: [
      { fields: ["academic_year_id", "is_active"] },
      { unique: true, fields: ["academic_year_id", "term_number"] },
      { unique: true, fields: ["academic_year_id", "term_name"] },
    ],
    validate: {
      validDateRange() {
        if (this.start_date && this.end_date && this.end_date < this.start_date) {
          throw new Error("AcademicTerm end_date must be >= start_date");
        }
      },
    },
  }
);
