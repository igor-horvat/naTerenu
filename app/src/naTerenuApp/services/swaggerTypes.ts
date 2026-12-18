export interface RouteGetDto {
    routeVersionID: number;
}

export interface RouteDeORActivateDto {
    RouteID: number;
    Type: 'user' | 'company';
    Act: 0 | 1;
}

export interface RouteUpdateLengthDto {
    routeVersionID: number;
    duration: number;
    length: number;
}

export interface RouteUpdateNameDto {
    routeID: number;
    routeName: string;
    routeDetails?: string;
    routeTags?: string[];
}

export interface SaveNewScheduleDto {
    UserID: number;
    RouteID: number;
    RouteVersionID?: number;
    StartDate: string;
    RepeatType?: 'none' | 'weekly';
    RepeatDays?: number[];
    RepeatEndDate?: string;
}

export interface DrivePositionSaveDto {
    DriveID: number;
    lat: number;
    lng: number;
}

export interface UserPositionSaveDto {
    lat: number;
    lng: number;
}

export interface UserNearbyResult {
    UserID: number;
    Name: string;
    Surname: string;
    DistanceKm: number | null;
    LastSeen: string | null;
    IsFollowing: number;
}

export interface UserSearchResult {
    UserID: number;
    Name: string;
    Surname: string;
    IsFollowing: number;
}

export interface UserProfile {
    UserID: number;
    Name: string;
    Surname: string;
    IsFollowing: number;
    FollowerCount: number;
    FollowingCount: number;
}

export interface CompanySearchResult {
    CompanyID: number;
    CompanyName: string;
    TownName: string;
    StateName: string;
    JoinStatus: number; // -1=none, 0=pending, 1=member, 2=rejected
}

export interface FollowResult {
    IsFollowing: number;
}

export interface CompanyProfile {
    CompanyID: number;
    CompanyName: string;
    TownName: string;
    StateName: string;
    StreetAddress: string;
    StreetNumber: string;
    EmployeeCount: number;
    RouteCount: number;
    OwnerUserID: number | null;
    UserCompanyRole: number | null; // 0=driver, 1=manager, 2=owner; null if not a member
    JoinStatus: number; // -1=none, 0=pending, 1=member, -2=member of different company
}

export interface CompanyJoinResult {
    JoinStatus: number;
}

