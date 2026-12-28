import { DataTypes } from "sequelize";
import { sequelize } from "../config/db.js";

export const Teacher = sequelize.define(
  "Phase1Teacher",
  {
    teacher_id: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true,
    },
    user_id: {
      type: DataTypes.INTEGER,
      allowNull: false,
      unique: true,
    },
    department_id: {
      type: DataTypes.INTEGER,
      allowNull: false,
    },
    staff_code: {
      type: DataTypes.STRING(40),
      allowNull: false,
      unique: true,
    },
    academic_rank: {
      type: DataTypes.STRING(80),
      allowNull: false,
      defaultValue: "Lecturer",
    },
    is_active: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: true,
    },
  },
  {
    tableName: "sis_teachers",
    freezeTableName: true,
    timestamps: true,
    indexes: [{ fields: ["department_id"] }, { fields: ["is_active"] }],
  }
);
