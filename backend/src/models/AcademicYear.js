import { DataTypes } from "sequelize";
import { sequelize } from "../config/db.js";

export const AcademicYear = sequelize.define(
  "Phase1AcademicYear",
  {
    academic_year_id: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true,
    },
    year_label: {
      type: DataTypes.STRING(20),
      allowNull: false,
      unique: true,
    },
    start_date: {
      type: DataTypes.DATEONLY,
      allowNull: false,
    },
    end_date: {
      type: DataTypes.DATEONLY,
      allowNull: false,
    },
    is_current: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
    },
  },
  {
    tableName: "sis_academic_years",
    freezeTableName: true,
    timestamps: true,
    validate: {
      validDateRange() {
        if (this.start_date && this.end_date && this.end_date < this.start_date) {
          throw new Error("AcademicYear end_date must be >= start_date");
        }
      },
    },
  }
);
