import { DataTypes } from "sequelize";
import { sequelize } from "../config/db.js";

export const Role = sequelize.define(
  "Phase1Role",
  {
    role_id: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true,
    },
    role_name: {
      type: DataTypes.ENUM(
        "admin",
        "central_registrar",
        "college_registrar",
        "department_head",
        "faculty",
        "student"
      ),
      allowNull: false,
      unique: true,
    },
    description: {
      type: DataTypes.STRING(255),
      allowNull: true,
    },
  },
  {
    tableName: "sis_roles",
    freezeTableName: true,
    timestamps: true,
  }
);
