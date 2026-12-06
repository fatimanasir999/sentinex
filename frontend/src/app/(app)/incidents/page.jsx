'use client';
import { useApp } from '@/context/AppContext';
import { RANGE_NAME } from '@/lib/constants';
import PageHeader from '@/components/FilterBar';
import IncidentTable from '@/components/IncidentTable';

export default function IncidentsPage() {
  const { view, range } = useApp();
  return (
    <>
      <PageHeader title="Incidents" subtitle={`Violation log · ${RANGE_NAME[range]}`} />
      <IncidentTable incidents={view.cur} />
    </>
  );
}
