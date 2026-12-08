import { DEVICE_CATEGORY_CATALOG, DeviceCommand, SmartPlugDevice } from './types';

export const COMMAND_TTL_MS = 30_000;

export interface ToggleCheckResult {
  allowed: boolean;
  reason?: string;
  requiresConfirmation: boolean;
  confirmationTitle?: string;
  confirmationMessage?: string;
}

export function evaluateDeviceToggleSafety(
  device: SmartPlugDevice,
  targetState: 'on' | 'off'
): ToggleCheckResult {
  if (!device.loadCompatible || device.ratedAmps > device.plugMaxAmps) {
    return {
      allowed: false,
      requiresConfirmation: false,
      reason: `${device.name} draws up to ${device.ratedAmps}A, exceeding this smart plug's ${device.plugMaxAmps}A rating. A professionally installed heavy-duty switch is required.`,
    };
  }

  if (device.connectionStatus === 'offline') {
    return {
      allowed: false,
      requiresConfirmation: false,
      reason: `${device.name} is offline. Commands cannot be delivered until the plug reconnects.`,
    };
  }

  if (targetState === 'off') {
    const meta = DEVICE_CATEGORY_CATALOG[device.category];
    if (device.category === 'refrigerator') {
      return {
        allowed: true,
        requiresConfirmation: true,
        confirmationTitle: 'Turn off Refrigerator?',
        confirmationMessage:
          meta.criticalConfirmation ??
          'Turning off your refrigerator may cause food spoilage.',
      };
    }

    if (device.category === 'wifi_router') {
      return {
        allowed: true,
        requiresConfirmation: true,
        confirmationTitle: 'Turn off Wi-Fi Router?',
        confirmationMessage:
          meta.criticalConfirmation ??
          'Turning off the Wi-Fi router may disconnect smart plugs and stop remote control from BillSight.',
      };
    }
  }

  return {
    allowed: true,
    requiresConfirmation: false,
  };
}

export function isCommandExpired(cmd: Pick<DeviceCommand, 'expiresAt' | 'status'>, nowMs = Date.now()): boolean {
  if (cmd.status === 'confirmed') return false;
  return new Date(cmd.expiresAt).getTime() <= nowMs;
}

export function canRetryCommand(cmd: DeviceCommand, nowMs = Date.now()): boolean {
  return (cmd.status === 'failed' || cmd.status === 'expired') && !isCommandExpired(cmd, nowMs);
}
