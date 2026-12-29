import type { ImagePosition } from '../src/types.ts';

export interface SeedPicture {
  id: string;
  title: string;
  filename: string;
  mimeType: string;
}

export interface SeedSong {
  id: string;
  title: string;
  subtitle: string;
  lyrics: string;
  chorus?: string;
  imagePosition: ImagePosition;
  pictureIds: string[];
  wordsPerSlide: number;
}

export const SEED_PICTURES: SeedPicture[] = [
  {
    id: 'pic-children-singing',
    title: 'Children Singing by the Piano',
    filename: 'picture_children_singing_1797385992204.jpg',
    mimeType: 'image/jpeg',
  },
  {
    id: 'pic-sunlit-meadow',
    title: 'Sunlit Wildflower Meadow',
    filename: 'picture_sunlit_meadow_1797385992275.jpg',
    mimeType: 'image/jpeg',
  },
  {
    id: 'pic-family-home',
    title: 'Warm Cottage Home',
    filename: 'picture_family_home_1797385995525.jpg',
    mimeType: 'image/jpeg',
  },
  {
    id: 'pic-starry-sky',
    title: 'Starry Evening Path',
    filename: 'picture_starry_sky_1797385992521.jpg',
    mimeType: 'image/jpeg',
  },
  {
    id: 'pic-shepherd-lambs',
    title: 'Lambs Under the Olive Tree',
    filename: 'picture_shepherd_lambs_1797385993114.jpg',
    mimeType: 'image/jpeg',
  },
];

export const SEED_SONGS: SeedSong[] = [
  {
    id: 'song-sunbeam',
    title: 'Jesus Wants Me for a Sunbeam',
    subtitle: 'Nellie Talbot · Traditional Primary Song',
    imagePosition: 'right',
    pictureIds: ['pic-sunlit-meadow', 'pic-children-singing'],
    wordsPerSlide: 22,
    lyrics: `Jesus wants me for a sunbeam,
To shine for Him each day.
In every way try to please Him,
At home, at school, at play.

Jesus wants me to be loving,
And kind to all I see.
Showing how pleasant and happy
His little one can be.`,
    chorus: `A sunbeam, a sunbeam,
Jesus wants me for a sunbeam.
A sunbeam, a sunbeam,
I'll be a sunbeam for Him.`,
  },
  {
    id: 'song-little-light',
    title: 'This Little Light of Mine',
    subtitle: 'Traditional Spiritual',
    imagePosition: 'left',
    pictureIds: ['pic-starry-sky', 'pic-children-singing'],
    wordsPerSlide: 22,
    lyrics: `This little light of mine, I'm gonna let it shine.
This little light of mine, I'm gonna let it shine.
This little light of mine, I'm gonna let it shine,
Let it shine, let it shine, let it shine!

Everywhere I go, I'm gonna let it shine.
Everywhere I go, I'm gonna let it shine.
Everywhere I go, I'm gonna let it shine,
Let it shine, let it shine, let it shine!

Hide it under a bushel? No! I'm gonna let it shine!
Hide it under a bushel? No! I'm gonna let it shine!
Let it shine 'til Jesus comes, I'm gonna let it shine,
Let it shine, let it shine, let it shine!`,
  },
  {
    id: 'song-bright-beautiful',
    title: 'All Things Bright and Beautiful',
    subtitle: 'Cecil Frances Alexander',
    imagePosition: 'alternate',
    pictureIds: ['pic-sunlit-meadow', 'pic-shepherd-lambs', 'pic-family-home'],
    wordsPerSlide: 24,
    lyrics: `All things bright and beautiful,
All creatures great and small,
All things wise and wonderful,
The Lord God made them all.

Each little flower that opens,
Each little bird that sings,
He made their glowing colors,
He made their tiny wings.

He gave us eyes to see them,
And lips that we might tell
How great is God Almighty,
Who has made all things well.`,
  },
  {
    id: 'song-little-children',
    title: 'Jesus Loves the Little Children',
    subtitle: 'C. H. Woolston & George F. Root',
    imagePosition: 'right',
    pictureIds: ['pic-children-singing', 'pic-shepherd-lambs'],
    wordsPerSlide: 22,
    lyrics: `Jesus loves the little children,
All the children of the world.
Every color, every race,
All are covered by His grace.
Jesus loves the little children of the world.

Jesus cares for all the children,
All the children of the world.
Morning, noon, and through the night,
Guides their footsteps in His light.
Jesus cares for all the children of the world.`,
  },
];
