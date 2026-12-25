'use client';

import DateRangeForm, { DateRangeFormProps } from '../dateRangeForm';

const ModifyPoll = (props: DateRangeFormProps) => (
  <DateRangeForm kind="poll" {...props} />
);

export default ModifyPoll;
