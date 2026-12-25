'use client';

import DateRangeForm, { DateRangeFormProps } from '../dateRangeForm';

const ModifyTimedChallenge = (props: DateRangeFormProps) => (
  <DateRangeForm kind="challenge" {...props} />
);

export default ModifyTimedChallenge;
