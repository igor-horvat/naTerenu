export class PushTokenEntity {
    UserDeviceTokenID!: number;
    UserID!: number;
    PushToken!: string;
    Platform!: 'ios' | 'android' | 'web';
    DeviceID!: string | null;
    AppVersion!: string | null;
    LastSeenLC!: string;
}
