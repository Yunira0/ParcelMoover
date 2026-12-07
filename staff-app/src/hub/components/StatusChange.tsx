import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';

import { RiderSheet } from '@/hub/components/RiderSheet';
import { Button, Choices, Field, Heading, styles } from '@/hub/components/ui';
import { tones } from '@/hub/constants/theme';
import { changeStatus, needsRemark, needsRider, nextStatuses, STATUS_LABELS } from '@/hub/lib/parcels';
import type { ParcelStatus } from '@/hub/lib/types';

/** Next status, remark and Change Status for parcels that share one status. */
export function StatusChange({
  ids,
  from,
  heading,
  onDone,
}: {
  ids: string[];
  from: ParcelStatus;
  heading?: string;
  onDone: (to: ParcelStatus) => void;
}) {
  const options = nextStatuses(from);
  const [to, setTo] = useState<ParcelStatus | null>(options[0] ?? null);
  const [remark, setRemark] = useState('');
  const [picking, setPicking] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  // A different selection can mean a different status to start from.
  useEffect(() => {
    setTo(nextStatuses(from)[0] ?? null);
    setError('');
  }, [from]);

  if (!to || options.length === 0) {
    return <Text style={styles.muted}>No change for {STATUS_LABELS[from]} here. Use the web.</Text>;
  }

  const submit = async (riderId?: string) => {
    if (needsRemark(to) && !remark.trim()) return setError('Add a remark.');
    if (needsRider(to) && !riderId) return setPicking(true);
    setError('');
    setSaving(true);
    try {
      await changeStatus(ids, to, { riderId, remarks: remark });
      setPicking(false);
      setRemark('');
      onDone(to);
    } catch (e) {
      setPicking(false);
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const labels = options.map((s) => STATUS_LABELS[s]);
  return (
    <View style={{ gap: 10 }}>
      <Heading>{heading ?? 'Next status'}</Heading>
      <Choices
        onChange={(label) => {
          setTo(options[labels.indexOf(label)]);
          setError('');
        }}
        options={labels}
        value={STATUS_LABELS[to]}
      />
      <Field
        label={needsRemark(to) ? 'Remark *' : 'Remark'}
        multiline
        onChangeText={setRemark}
        style={[styles.input, { minHeight: 72, paddingTop: 12, textAlignVertical: 'top' }]}
        value={remark}
      />
      {error ? <Text style={{ color: tones.danger.text }}>{error}</Text> : null}
      <Button label="Change Status" loading={saving && !picking} onPress={() => submit()} variant="primary" />
      <RiderSheet
        count={ids.length}
        onAssign={(riderId) => submit(riderId)}
        onClose={() => setPicking(false)}
        open={picking}
        saving={saving}
      />
    </View>
  );
}
