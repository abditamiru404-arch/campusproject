"use strict";

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable("cost_sharing_agreements", {
      id: {
        type: Sequelize.INTEGER,
        primaryKey: true,
        autoIncrement: true,
        allowNull: false,
      },
      agreement_id: {
        type: Sequelize.STRING(64),
        allowNull: false,
        unique: true,
      },
      student_id: {
        type: Sequelize.STRING,
        allowNull: false,
        references: {
          model: "students",
          key: "student_id",
        },
        onUpdate: "CASCADE",
        onDelete: "RESTRICT",
      },
      academic_year: {
        type: Sequelize.STRING(20),
        allowNull: false,
      },
      semester: {
        type: Sequelize.ENUM("I", "II"),
        allowNull: false,
      },
      beneficiary_status: {
        type: Sequelize.ENUM(
          "REGULAR_COST_SHARING",
          "SELF_SPONSORED_EXTENSION",
          "SCHOLARSHIP"
        ),
        allowNull: false,
      },
      food_service_type: {
        type: Sequelize.ENUM("IN_KIND", "IN_CASH", "NONE"),
        allowNull: false,
      },
      dormitory_service_type: {
        type: Sequelize.ENUM("IN_KIND", "IN_CASH", "NONE"),
        allowNull: false,
      },
      tuition_cost: {
        type: Sequelize.DECIMAL(12, 2),
        allowNull: false,
        defaultValue: 0.0,
      },
      food_cost: {
        type: Sequelize.DECIMAL(12, 2),
        allowNull: false,
        defaultValue: 0.0,
      },
      dormitory_cost: {
        type: Sequelize.DECIMAL(12, 2),
        allowNull: false,
        defaultValue: 0.0,
      },
      total_obligation: {
        type: Sequelize.DECIMAL(12, 2),
        allowNull: false,
        defaultValue: 0.0,
      },
      agreement_signed: {
        type: Sequelize.BOOLEAN,
        allowNull: false,
        defaultValue: false,
      },
      signed_by: {
        type: Sequelize.INTEGER,
        allowNull: true,
      },
      signed_at: {
        type: Sequelize.DATE,
        allowNull: true,
      },
      clearance_status: {
        type: Sequelize.ENUM("PENDING", "APPROVED", "HOLD"),
        allowNull: false,
        defaultValue: "PENDING",
      },
      cleared_by: {
        type: Sequelize.INTEGER,
        allowNull: true,
      },
      cleared_at: {
        type: Sequelize.DATE,
        allowNull: true,
      },
      created_by: {
        type: Sequelize.INTEGER,
        allowNull: true,
      },
      updated_by: {
        type: Sequelize.INTEGER,
        allowNull: true,
      },
      remarks: {
        type: Sequelize.TEXT,
        allowNull: true,
      },
      createdAt: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.fn("NOW"),
      },
      updatedAt: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.fn("NOW"),
      },
    });

    await queryInterface.addIndex(
      "cost_sharing_agreements",
      ["student_id", "academic_year", "semester"],
      {
        name: "uniq_cost_sharing_student_year_semester",
        unique: true,
      }
    );

    await queryInterface.addIndex(
      "cost_sharing_agreements",
      ["academic_year", "semester"],
      { name: "idx_cost_sharing_academic_period" }
    );

    await queryInterface.addIndex(
      "cost_sharing_agreements",
      ["clearance_status"],
      { name: "idx_cost_sharing_clearance_status" }
    );
  },

  async down(queryInterface) {
    await queryInterface.dropTable("cost_sharing_agreements");
  },
};
