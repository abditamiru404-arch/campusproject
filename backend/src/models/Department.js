import { DataTypes } from "sequelize";
import { sequelize } from "../config/db.js";

export const Department = sequelize.define(
  "Phase1Department",
  {
    department_id: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true,
    },
    college_id: {
      type: DataTypes.INTEGER,
      allowNull: false,
    },
    department_code: {
      type: DataTypes.STRING(20),
      allowNull: false,
    },
    department_name: {
      type: DataTypes.STRING(150),
      allowNull: false,
    },
    description: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    is_active: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: true,
    },
  },
  {
    tableName: "sis_departments",
    freezeTableName: true,
    timestamps: true,
    indexes: [
      { fields: ["college_id"] },
      { unique: true, fields: ["college_id", "department_code"] },
      { unique: true, fields: ["college_id", "department_name"] },
    ],
  }
);
