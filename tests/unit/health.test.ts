import { describe, it, expect } from 'vitest';
import { deviceService } from '../../src/modules/devices/device.service.js';

describe('Device Health Status Calculation', () => {
  it('should return OFFLINE when lastSeenAt is null or undefined', () => {
    expect(deviceService.calculateHealth(null)).toBe('OFFLINE');
    expect(deviceService.calculateHealth(undefined)).toBe('OFFLINE');
  });

  it('should return ONLINE when last message was received within 30 seconds', () => {
    const recent = new Date(Date.now() - 15 * 1000); // 15 seconds ago
    expect(deviceService.calculateHealth(recent)).toBe('ONLINE');
  });

  it('should return WARNING when last message was received between 30 and 120 seconds ago', () => {
    const warningTime = new Date(Date.now() - 60 * 1000); // 60 seconds ago
    expect(deviceService.calculateHealth(warningTime)).toBe('WARNING');
  });

  it('should return OFFLINE when last message was received more than 120 seconds ago', () => {
    const staleTime = new Date(Date.now() - 180 * 1000); // 3 minutes ago
    expect(deviceService.calculateHealth(staleTime)).toBe('OFFLINE');
  });
});
