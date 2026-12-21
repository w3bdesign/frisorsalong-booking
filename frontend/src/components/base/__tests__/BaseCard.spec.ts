import { describe, it, expect } from 'vitest';
import { mount } from '@vue/test-utils';
import { defineComponent, h } from 'vue';
import BaseCard from '../BaseCard.vue';

const TestIconComponent = defineComponent({
  name: 'TestIcon',
  render() {
    return h('svg', { 'data-testid': 'test-icon' }, 'Test Icon');
  },
});

describe('BaseCard', () => {
  it('renders properly with default props', () => {
    const wrapper = mount(BaseCard, {
      props: {
        title: 'Test Title',
        value: '42'
      }
    });
    expect(wrapper.text()).toContain('Test Title');
    expect(wrapper.text()).toContain('42');
    expect(wrapper.find('.bg-primary-100').exists()).toBe(true);
    expect(wrapper.find('.text-primary-600').exists()).toBe(true);
  });

  it('applies different colors correctly', () => {
    const colors = ['green', 'blue', 'red', 'yellow'] as const;
    colors.forEach(color => {
      const wrapper = mount(BaseCard, {
        props: {
          title: 'Test',
          value: '42',
          color
        }
      });
      expect(wrapper.find(`.bg-${color}-100`).exists()).toBe(true);
      expect(wrapper.find(`.text-${color}-600`).exists()).toBe(true);
    });
  });

  it('renders slot content', () => {
    const wrapper = mount(BaseCard, {
      props: {
        title: 'Test',
        value: '42'
      },
      slots: {
        icon: () => h(TestIconComponent)
      }
    });
    expect(wrapper.find('[data-testid="test-icon"]').exists()).toBe(true);
  });

  it('formats number values correctly', () => {
    const wrapper = mount(BaseCard, {
      props: {
        title: 'Test',
        value: 42
      }
    });
    expect(wrapper.text()).toContain('42');
  });

  it('renders with all props', () => {
    const wrapper = mount(BaseCard, {
      props: {
        title: 'Complex Test',
        value: 1000,
        color: 'green'
      },
      slots: {
        icon: () => h(TestIconComponent)
      }
    });
    expect(wrapper.text()).toContain('Complex Test');
    expect(wrapper.text()).toContain('1000');
    expect(wrapper.find('.bg-green-100').exists()).toBe(true);
    expect(wrapper.find('.text-green-600').exists()).toBe(true);
    expect(wrapper.find('[data-testid="test-icon"]').exists()).toBe(true);
  });

  it('uses an h2 title, a decorative icon and an AA-contrast value colour', () => {
    const wrapper = mount(BaseCard, { props: { title: 'Totalt', value: 3, color: 'green' } });

    expect(wrapper.find('h2').text()).toBe('Totalt');
    expect(wrapper.find('[aria-hidden="true"]').classes()).toContain('text-green-600');
    expect(wrapper.find('p').classes()).toContain('text-green-700');
  });
});
