import { sequelize } from "../config/db.js";
import { DataTypes } from "sequelize";

export const SubjectPrerequisite = sequelize.define(
  "SubjectPrerequisite",
  {
    id: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true,
    },
    subject_id: {
      type: DataTypes.STRING,
      allowNull: false,
    },
    prerequisite_subject_id: {
      type: DataTypes.STRING,
      allowNull: false,
    },
  },
  {
    tableName: "subject_prerequisites",
    freezeTableName: true,
    timestamps: false,
    indexes: [
      {
        unique: true,
        fields: ["subject_id", "prerequisite_subject_id"],
      },
    ],
  }
);
