'use strict';

module.exports = {
  async up(queryInterface, DataTypes) {
    await queryInterface.createTable('colleges', {
      college_id: { type: DataTypes.STRING(20), primaryKey: true },
      college_code: { type: DataTypes.STRING(20), allowNull: false, unique: true },
      college_name: { type: DataTypes.STRING(150), allowNull: false, unique: true },
      dean_faculty_id: { type: DataTypes.STRING, allowNull: true },
      createdAt: { allowNull: false, type: DataTypes.DATE, defaultValue: DataTypes.literal('CURRENT_TIMESTAMP') },
      updatedAt: { allowNull: false, type: DataTypes.DATE, defaultValue: DataTypes.literal('CURRENT_TIMESTAMP') },
    });

    await queryInterface.createTable('registrars', {
      registrar_id: { type: DataTypes.STRING(30), primaryKey: true },
      user_id: {
        type: DataTypes.INTEGER,
        allowNull: false,
        unique: true,
        references: { model: 'users', key: 'user_id' },
      },
      scope_type: { type: DataTypes.ENUM('CENTRAL', 'COLLEGE'), allowNull: false, defaultValue: 'COLLEGE' },
      college_id: {
        type: DataTypes.STRING(20),
        allowNull: true,
        references: { model: 'colleges', key: 'college_id' },
        onDelete: 'RESTRICT',
      },
      full_name: { type: DataTypes.STRING(150), allowNull: false },
      email: { type: DataTypes.STRING(150), allowNull: false, unique: true },
      phone: { type: DataTypes.STRING(30), allowNull: true },
      createdAt: { allowNull: false, type: DataTypes.DATE, defaultValue: DataTypes.literal('CURRENT_TIMESTAMP') },
      updatedAt: { allowNull: false, type: DataTypes.DATE, defaultValue: DataTypes.literal('CURRENT_TIMESTAMP') },
    });

    await queryInterface.addColumn('departments', 'college_id', {
      type: DataTypes.STRING(20),
      allowNull: true,
      references: { model: 'colleges', key: 'college_id' },
      onDelete: 'RESTRICT',
    });
    await queryInterface.addIndex('departments', ['college_id'], { name: 'idx_departments_college_id' });
  },

  async down(queryInterface) {
    await queryInterface.removeIndex('departments', 'idx_departments_college_id');
    await queryInterface.removeColumn('departments', 'college_id');
    await queryInterface.dropTable('registrars');
    await queryInterface.dropTable('colleges');
  },
};
