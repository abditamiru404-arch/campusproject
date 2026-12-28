import { sequelize } from "../config/db.js";
import { DataTypes } from "sequelize";

export const BENEFICIARY_STATUSES = [
  "REGULAR_COST_SHARING",
  "SELF_SPONSORED_EXTENSION",
  "SCHOLARSHIP",
];

export const SERVICE_TYPES = ["IN_KIND", "IN_CASH", "NONE"];

export const COST_SHARING_SEMESTERS = ["I", "II"];

export const CLEARANCE_STATUSES = ["PENDING", "APPROVED", "HOLD"];

export const CostSharingAgreement = sequelize.define(
  "CostSharingAgreement",
  {
    id: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true,
    },
    agreement_id: {
      type: DataTypes.STRING(64),
      allowNull: false,
      unique: true,
    },
    student_id: {
      type: DataTypes.STRING,
      allowNull: false,
    },
    academic_year: {
      type: DataTypes.STRING(20),
      allowNull: false,
    },
    semester: {
      type: DataTypes.ENUM(...COST_SHARING_SEMESTERS),
      allowNull: false,
    },
    beneficiary_status: {
      type: DataTypes.ENUM(...BENEFICIARY_STATUSES),
      allowNull: false,
    },
    food_service_type: {
      type: DataTypes.ENUM(...SERVICE_TYPES),
      allowNull: false,
    },
    dormitory_service_type: {
      type: DataTypes.ENUM(...SERVICE_TYPES),
      allowNull: false,
    },
    tuition_cost: {
      type: DataTypes.DECIMAL(12, 2),
      allowNull: false,
      defaultValue: 0.0,
      validate: { min: 0 },
    },
    food_cost: {
      type: DataTypes.DECIMAL(12, 2),
      allowNull: false,
      defaultValue: 0.0,
      validate: { min: 0 },
    },
    dormitory_cost: {
      type: DataTypes.DECIMAL(12, 2),
      allowNull: false,
      defaultValue: 0.0,
      validate: { min: 0 },
    },
    total_obligation: {
      type: DataTypes.DECIMAL(12, 2),
      allowNull: false,
      defaultValue: 0.0,
      validate: { min: 0 },
    },
    agreement_signed: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
    },
    signed_by: {
      type: DataTypes.INTEGER,
      allowNull: true,
    },
    signed_at: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    clearance_status: {
      type: DataTypes.ENUM(...CLEARANCE_STATUSES),
      allowNull: false,
      defaultValue: "PENDING",
    },
    cleared_by: {
      type: DataTypes.INTEGER,
      allowNull: true,
    },
    cleared_at: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    created_by: {
      type: DataTypes.INTEGER,
      allowNull: true,
    },
    updated_by: {
      type: DataTypes.INTEGER,
      allowNull: true,
    },
    remarks: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
  },
  {
    tableName: "cost_sharing_agreements",
    freezeTableName: true,
    timestamps: true,
    indexes: [
      {
        name: "uniq_cost_sharing_student_year_semester",
        unique: true,
        fields: ["student_id", "academic_year", "semester"],
      },
      {
        name: "idx_cost_sharing_academic_period",
        fields: ["academic_year", "semester"],
      },
      {
        name: "idx_cost_sharing_clearance_status",
        fields: ["clearance_status"],
      },
    ],
  }
);
