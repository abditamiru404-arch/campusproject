import { sequelize } from "../config/db.js";
import { DataTypes } from "sequelize";

export const Semester = sequelize.define(
  "Semester",
  {
    semester_id: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true,
    },
    academic_year: {
      type: DataTypes.STRING(20),
      allowNull: false,
      comment: "e.g. 2026-2027",
    },
    term: {
      type: DataTypes.ENUM("Fall", "Spring", "Summer"),
      allowNull: false,
    },
    start_date: {
      type: DataTypes.DATEONLY,
      allowNull: false,
    },
    end_date: {
      type: DataTypes.DATEONLY,
      allowNull: false,
    },
    add_drop_deadline: {
      type: DataTypes.DATEONLY,
      allowNull: false,
    },
    is_active: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
    },
  },
  {
    tableName: "semesters",
    freezeTableName: true,
    timestamps: true,
    indexes: [
      {
        unique: true,
        fields: ["academic_year", "term"],
      },
    ],
  }
);
