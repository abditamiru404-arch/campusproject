import { DataTypes } from "sequelize";
import { sequelize } from "../config/db.js";

export const College = sequelize.define(
  "Phase1College",
  {
    college_id: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true,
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
    tableName: "sis_colleges",
    freezeTableName: true,
    timestamps: true,
    indexes: [{ unique: true, fields: ["college_code"] }, { unique: true, fields: ["college_name"] }],
  }
);
