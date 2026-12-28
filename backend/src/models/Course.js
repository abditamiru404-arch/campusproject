import { DataTypes } from "sequelize";
import { sequelize } from "../config/db.js";

export const Course = sequelize.define(
  "Phase1Course",
  {
    course_id: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true,
    },
    department_id: {
      type: DataTypes.INTEGER,
      allowNull: false,
    },
    course_code: {
      type: DataTypes.STRING(20),
      allowNull: false,
      unique: true,
    },
    course_title: {
      type: DataTypes.STRING(150),
      allowNull: false,
    },
    description: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    credit_hours: {
      type: DataTypes.DECIMAL(3, 1),
      allowNull: false,
      validate: { min: 0.5, max: 12 },
    },
    prerequisite_course_id: {
      type: DataTypes.INTEGER,
      allowNull: true,
    },
    is_active: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: true,
    },
  },
  {
    tableName: "sis_courses",
    freezeTableName: true,
    timestamps: true,
    indexes: [{ fields: ["department_id"] }, { unique: true, fields: ["course_code"] }],
    validate: {
      noSelfPrerequisite() {
        if (
          this.course_id &&
          this.prerequisite_course_id &&
          Number(this.course_id) === Number(this.prerequisite_course_id)
        ) {
          throw new Error("A course cannot be its own prerequisite");
        }
      },
    },
  }
);
