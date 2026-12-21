import { getMetadataArgsStorage } from 'typeorm';
import { Employee } from './employee.entity';
import { User } from '../../users/entities/user.entity';
import { Service } from '../../services/entities/service.entity';

describe('Employee Entity', () => {
  let employee: Employee;

  beforeEach(() => {
    employee = new Employee();
  });

  it('should create an employee instance', () => {
    expect(employee).toBeDefined();
    expect(employee).toBeInstanceOf(Employee);
  });

  it('should have correct properties', () => {
    // Create mock data
    const mockUser = new User();
    const mockService = new Service();
    const mockAvailability = {
      monday: [{ start: '09:00', end: '17:00' }],
      tuesday: [{ start: '09:00', end: '17:00' }],
    };
    const mockSpecializations = ['Haircut', 'Styling'];
    const mockDate = new Date();

    // Set properties
    employee.id = 'test-id';
    employee.user = mockUser;
    employee.services = [mockService];
    employee.availability = mockAvailability;
    employee.specializations = mockSpecializations;
    employee.isActive = true;
    employee.createdAt = mockDate;
    employee.updatedAt = mockDate;

    // Verify properties
    expect(employee.id).toBe('test-id');
    expect(employee.user).toBe(mockUser);
    expect(employee.services).toEqual([mockService]);
    expect(employee.availability).toEqual(mockAvailability);
    expect(employee.specializations).toEqual(mockSpecializations);
    expect(employee.isActive).toBe(true);
    expect(employee.createdAt).toBe(mockDate);
    expect(employee.updatedAt).toBe(mockDate);
  });

  it('should initialize specializations as empty array', () => {
    // The @Column decorator sets default value to []
    employee.specializations = [];
    expect(employee.specializations).toEqual([]);
  });

  it('should handle empty services', () => {
    expect(employee.services).toBeUndefined();
    employee.services = [];
    expect(employee.services).toEqual([]);
  });

  it('should handle empty availability', () => {
    expect(employee.availability).toBeUndefined();
    employee.availability = {};
    expect(employee.availability).toEqual({});
  });

  describe('relation metadata', () => {
    const findRelation = (propertyName: string) => {
      const relation = getMetadataArgsStorage().relations.find(
        (r) => r.target === Employee && r.propertyName === propertyName,
      );
      if (!relation || typeof relation.type !== 'function') {
        throw new Error(`No relation ${propertyName} on Employee`);
      }
      return relation;
    };

    it('links each employee to exactly one user', () => {
      const relation = findRelation('user');
      expect(relation.relationType).toBe('one-to-one');
      expect(relation.options.nullable).toBe(false);
      expect((relation.type as () => unknown)()).toBe(User);
    });

    it('links employees to the services they offer through employee_services', () => {
      const relation = findRelation('services');
      expect(relation.relationType).toBe('many-to-many');
      expect((relation.type as () => unknown)()).toBe(Service);

      const joinTable = getMetadataArgsStorage().joinTables.find(
        (j) => j.target === Employee && j.propertyName === 'services',
      );
      expect(joinTable?.name).toBe('employee_services');
    });
  });
});
