import { DataTypes } from "sequelize";
import { sequelize } from "../config/db.js";

export const ExamMark = sequelize.define(
  "Phase1ExamMark",
  {
    mark_id: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true,
    },
    assessment_id: {
      type: DataTypes.INTEGER,
      allowNull: false,
    },
    enrollment_id: {
      type: DataTypes.INTEGER,
      allowNull: false,
    },
    score: {
      type: DataTypes.DECIMAL(6, 2),
      allowNull: false,
      validate: { min: 0 },
    },
    remarks: {
      type: DataTypes.STRING(255),
      allowNull: true,
    },
  },
  {
    tableName: "sis_exam_marks",
    freezeTableName: true,
    timestamps: true,
    indexes: [
      { fields: ["enrollment_id"] },
      { unique: true, fields: ["assessment_id", "enrollment_id"] },
    ],
    hooks: {
      async beforeValidate(mark) {
        if (mark.assessment_id === undefined || mark.score === undefined) return;
        const AssessmentModel = sequelize.models.Phase1SectionAssessment;
        if (!AssessmentModel) return;
        const assessment = await AssessmentModel.findByPk(mark.assessment_id);
        if (assessment && Number(mark.score) > Number(assessment.max_score)) {
          throw new Error(
            `Score (${mark.score}) cannot exceed assessment max_score (${assessment.max_score})`
          );
        }
      },
    },
  }
);
