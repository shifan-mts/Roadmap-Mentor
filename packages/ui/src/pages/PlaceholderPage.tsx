import { EmptyState, PageHeader } from '../components/states';

export function PlaceholderPage({ title }: { title: string }) {
  return (
    <>
      <PageHeader title={title} />
      <EmptyState
        title="Coming next"
        description="This page is scaffolded and wired to the router."
      />
    </>
  );
}
