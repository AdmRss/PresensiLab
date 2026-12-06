export type Lab = {
  id: string;
  courseId: string;
  code: string;
  name: string;
  locationLabel: string;
  latitude: number;
  longitude: number;
  radiusM: number;
  gracePeriodMin: number;
  fineAmountIdr: number;
  archived: boolean;
};

export type LabFields = Omit<Lab, 'id' | 'courseId' | 'code' | 'archived'>;

export type Member = {
  id: string;
  uid: string;
  name: string;
  nim: string;
  labId: string;
  courseId: string;
};

export type InsertResult = {
  membership: Member;
  result: 'created' | 'updated';
};
