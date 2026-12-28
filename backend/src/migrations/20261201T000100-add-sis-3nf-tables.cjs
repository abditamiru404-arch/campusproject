'use strict';

module.exports = {
  async up(queryInterface, DataTypes) {
    // 1. Semesters
    await queryInterface.createTable('semesters', {
      semester_id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
      academic_year: { type: DataTypes.STRING(20), allowNull: false },
      term: { type: DataTypes.ENUM('Fall', 'Spring', 'Summer'), allowNull: false },
      start_date: { type: DataTypes.DATEONLY, allowNull: false },
      end_date: { type: DataTypes.DATEONLY, allowNull: false },
      add_drop_deadline: { type: DataTypes.DATEONLY, allowNull: false },
      is_active: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
      createdAt: { allowNull: false, type: DataTypes.DATE, defaultValue: DataTypes.literal('CURRENT_TIMESTAMP') },
      updatedAt: { allowNull: false, type: DataTypes.DATE, defaultValue: DataTypes.literal('CURRENT_TIMESTAMP') },
    });
    await queryInterface.addIndex('semesters', ['academic_year', 'term'], { unique: true, name: 'uq_semesters_year_term' });

    // 2. Subject Prerequisites
    await queryInterface.createTable('subject_prerequisites', {
      id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
      subject_id: {
        type: DataTypes.STRING,
        allowNull: false,
        references: { model: 'subjects', key: 'subject_id' },
        onDelete: 'CASCADE',
      },
      prerequisite_subject_id: {
        type: DataTypes.STRING,
        allowNull: false,
        references: { model: 'subjects', key: 'subject_id' },
        onDelete: 'CASCADE',
      },
    });
    await queryInterface.addIndex('subject_prerequisites', ['subject_id', 'prerequisite_subject_id'], {
      unique: true,
      name: 'uq_subject_prereq',
    });

    // 3. Course Sections
    await queryInterface.createTable('course_sections', {
      section_id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
      section_code: { type: DataTypes.STRING(10), allowNull: false },
      subject_id: {
        type: DataTypes.STRING,
        allowNull: false,
        references: { model: 'subjects', key: 'subject_id' },
      },
      semester_id: {
        type: DataTypes.INTEGER,
        allowNull: false,
        references: { model: 'semesters', key: 'semester_id' },
      },
      faculty_id: {
        type: DataTypes.STRING,
        allowNull: false,
        references: { model: 'faculties', key: 'faculty_id' },
      },
      room: { type: DataTypes.STRING(50), allowNull: true },
      schedule_summary: { type: DataTypes.STRING(100), allowNull: true },
      capacity: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 50 },
      enrolled_count: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
      createdAt: { allowNull: false, type: DataTypes.DATE, defaultValue: DataTypes.literal('CURRENT_TIMESTAMP') },
      updatedAt: { allowNull: false, type: DataTypes.DATE, defaultValue: DataTypes.literal('CURRENT_TIMESTAMP') },
    });
    await queryInterface.addIndex('course_sections', ['subject_id', 'semester_id', 'section_code'], {
      unique: true,
      name: 'uq_course_sections_sub_sem_code',
    });

    // 4. Enrollments
    await queryInterface.createTable('enrollments', {
      enrollment_id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
      student_id: {
        type: DataTypes.STRING,
        allowNull: false,
        references: { model: 'students', key: 'student_id' },
      },
      section_id: {
        type: DataTypes.INTEGER,
        allowNull: false,
        references: { model: 'course_sections', key: 'section_id' },
      },
      status: {
        type: DataTypes.ENUM('Enrolled', 'Dropped', 'Completed', 'Failed'),
        allowNull: false,
        defaultValue: 'Enrolled',
      },
      enrolled_at: { allowNull: false, type: DataTypes.DATE, defaultValue: DataTypes.literal('CURRENT_TIMESTAMP') },
      createdAt: { allowNull: false, type: DataTypes.DATE, defaultValue: DataTypes.literal('CURRENT_TIMESTAMP') },
      updatedAt: { allowNull: false, type: DataTypes.DATE, defaultValue: DataTypes.literal('CURRENT_TIMESTAMP') },
    });
    await queryInterface.addIndex('enrollments', ['student_id', 'section_id'], {
      unique: true,
      name: 'uq_enrollments_student_section',
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable('enrollments');
    await queryInterface.dropTable('course_sections');
    await queryInterface.dropTable('subject_prerequisites');
    await queryInterface.dropTable('semesters');
  },
};
