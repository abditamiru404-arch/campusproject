import { sequelize } from "../config/db.js";
import { DataTypes } from "sequelize";

export const College = sequelize.define(
  "College",
  {
    college_id: {
      type: DataTypes.STRING(20),
      primaryKey: true,
    },
    college_code: {
      type: DataTypes.STRING(20),
      allowNull: false,
      unique: true,
    },
    college_name: {
      type: DataTypes.STRING(150),
      allowNull: false,
      unique: true,
    },
    dean_faculty_id: {
      type: DataTypes.STRING,
      allowNull: true,
    },
    is_active: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: true,
    },
  },
  {
    tableName: "colleges",
    freezeTableName: true,
    timestamps: true,
  }
);
