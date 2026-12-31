import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, NotFoundException } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { RawgService } from '../src/rawg/rawg.service';

const TEST_API_KEY = 'e2e-test-key';

const mockRawgService = {
  searchGames: vi.fn().mockResolvedValue({
    results: [
      { id: 1, name: 'Doom', background_image: 'https://example.com/doom.jpg' },
    ],
  }),
  getPopularGames: vi.fn().mockResolvedValue({
    results: [
      {
        id: 2,
        name: 'Quake',
        background_image: 'https://example.com/quake.jpg',
        released: '1996-06-22',
        metacritic: 94,
      },
    ],
  }),
  getGameDetails: vi.fn().mockResolvedValue({
    id: 1,
    name: 'Doom',
    description_raw: 'A classic shooter.',
    released: '1993-12-10',
    background_image: 'https://example.com/doom.jpg',
    genres: [{ name: 'Shooter' }],
    platforms: [{ platform: { name: 'PC' } }],
  }),
};

describe('GamesController (e2e)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    // Set fallback env vars so module bootstraps without real secrets in CI.
    // RawgService is overridden below so RAWG_API_KEY is never used.
    // ClerkAuthGuard is not overridden (games are public) so CLERK_SECRET_KEY must be non-empty.
    process.env.API_KEY = TEST_API_KEY;
    process.env.RAWG_API_KEY ??= 'e2e-dummy-rawg-key';
    process.env.CLERK_SECRET_KEY ??= 'e2e-dummy-clerk-key';
    process.env.CLERK_PUBLISHABLE_KEY ??= 'e2e-dummy-clerk-publishable-key';
    process.env.DATABASE_URL ??= 'postgresql://postgres:postgres@localhost:5432/backlogify_test';

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(RawgService)
      .useValue(mockRawgService)
      .compile();

    app = moduleFixture.createNestApplication();
    // Filters, interceptors and pipes come from AppModule providers
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  describe('GET /games/search', () => {
    it('returns 400 when query param is missing', async () => {
      const res = await request(app.getHttpServer())
        .get('/games/search')
        .set('x-api-key', TEST_API_KEY);

      expect(res.status).toBe(400);
      expect(res.body.message).toContain('Search query is required');
    });

    it('returns 400 when query is whitespace only', async () => {
      const res = await request(app.getHttpServer())
        .get('/games/search')
        .query({ query: '   ' })
        .set('x-api-key', TEST_API_KEY);

      expect(res.status).toBe(400);
    });

    it('returns 200 with array of results for valid query', async () => {
      const res = await request(app.getHttpServer())
        .get('/games/search')
        .query({ query: 'doom' })
        .set('x-api-key', TEST_API_KEY);

      expect(res.status).toBe(200);
      expect(Array.isArray(res.body)).toBe(true);
      expect(res.body[0]).toMatchObject({ id: 1, name: 'Doom' });
    });

    it('returns 200 and forwards the page param', async () => {
      const res = await request(app.getHttpServer())
        .get('/games/search')
        .query({ query: 'doom', page: 2 })
        .set('x-api-key', TEST_API_KEY);

      expect(res.status).toBe(200);
      expect(mockRawgService.searchGames).toHaveBeenCalledWith('doom', 2);
    });

    it('returns 400 for a non-numeric or sub-1 page', async () => {
      const nonNumeric = await request(app.getHttpServer())
        .get('/games/search')
        .query({ query: 'doom', page: 'abc' })
        .set('x-api-key', TEST_API_KEY);

      expect(nonNumeric.status).toBe(400);

      const subOne = await request(app.getHttpServer())
        .get('/games/search')
        .query({ query: 'doom', page: 0 })
        .set('x-api-key', TEST_API_KEY);

      expect(subOne.status).toBe(400);
    });

    it('returns 401 when API key is missing', async () => {
      const res = await request(app.getHttpServer())
        .get('/games/search')
        .query({ query: 'doom' });

      expect(res.status).toBe(401);
    });
  });

  describe('GET /games/popular', () => {
    it('returns 200 with popular games (not swallowed by the :id route)', async () => {
      const res = await request(app.getHttpServer())
        .get('/games/popular')
        .set('x-api-key', TEST_API_KEY);

      expect(res.status).toBe(200);
      expect(res.body[0]).toMatchObject({
        id: 2,
        name: 'Quake',
        releaseDate: '1996-06-22',
        metacritic: 94,
      });
    });

    it('returns 401 when API key is missing', async () => {
      const res = await request(app.getHttpServer()).get('/games/popular');

      expect(res.status).toBe(401);
    });
  });

  describe('GET /games/:id', () => {
    it('returns 200 with game details for valid ID', async () => {
      const res = await request(app.getHttpServer())
        .get('/games/1')
        .set('x-api-key', TEST_API_KEY);

      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({ id: 1, name: 'Doom' });
    });

    it('serves repeat views from the cache', async () => {
      mockRawgService.getGameDetails.mockClear();

      for (let view = 0; view < 2; view++) {
        const res = await request(app.getHttpServer())
          .get('/games/3498')
          .set('x-api-key', TEST_API_KEY);
        expect(res.status).toBe(200);
      }

      expect(mockRawgService.getGameDetails).toHaveBeenCalledTimes(1);
    });

    it('returns 404 for a game RAWG does not have', async () => {
      mockRawgService.getGameDetails.mockRejectedValueOnce(new NotFoundException());

      const res = await request(app.getHttpServer())
        .get('/games/999999999')
        .set('x-api-key', TEST_API_KEY);

      expect(res.status).toBe(404);
    });
  });
});
