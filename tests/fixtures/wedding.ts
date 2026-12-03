import { demoWedding } from '../../src/lib/defaults';
export const weddingFixture = () => ({ ...demoWedding(), slug: 'kiem-thu', groom: { ...demoWedding().groom, name: 'Nguyễn Minh Hoàng Phương' }, bride: { ...demoWedding().bride, name: 'Trần Ngọc Ánh Nguyệt' } });
