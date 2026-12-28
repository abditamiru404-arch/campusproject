import { DataTypes } from "sequelize";
import { sequelize } from "../config/db.js";

export const ClassSection = sequelize.define(
  "Phase1ClassSection",
  {
    section_id: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true,
    },
    course_id: {
      type: DataTypes.INTEGER,
      allowNull: false,
    },
    term_id: {
      type: DataTypes.INTEGER,
      allowNull: false,
    },
    teacher_id: {
      type: DataTypes.INTEGER,
      allowNull: true,
    },
    section_code: {
      type: DataTypes.STRING(20),
      allowNull: false,
    },
    capacity: {
      type: DataTypes.INTEGER,
      allowNull: false,
      validate: { min: 1 },
    },
    enrolled_count: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0,
      validate: { min: 0 },
    },
    schedule_days: {
      type: DataTypes.STRING(50),
      allowNull: true,
    },
    start_time: {
      type: DataTypes.TIME,
      allowNull: true,
    },
    end_time: {
      type: DataTypes.TIME,
      allowNull: true,
    },
    room_location: {
      type: DataTypes.STRING(80),
      allowNull: true,
    },
  },
  {
    tableName: "sis_class_sections",
    freezeTableName: true,
    timestamps: true,
    indexes: [
      { fields: ["term_id", "course_id"] },
      { fields: ["teacher_id"] },
      { unique: true, fields: ["course_id", "term_id", "section_code"] },
    ],
    validate: {
      withinCapacity() {
        if (Number(this.enrolled_count) < 0 || Number(this.enrolled_count) > Number(this.capacity)) {
          throw new Error("enrolled_count must satisfy 0 <= enrolled_count <= capacity");
        }
      },
    },
  }
);
