import { protoMetadata } from './options';

describe('options', () => {
  it('generates types correctly', () => {
    expect(protoMetadata).toMatchSnapshot();
  });

  it('includes the options of enums nested in messages', () => {
    expect(protoMetadata.options?.messages?.['MyMessage']?.enums?.['MyNestedEnum']).toEqual({
      options: { my_enum_option: true },
      values: { NESTED_FOO: { my_enum_value_option: 654 } },
    });
  });

  it('includes every value of repeated options', () => {
    expect(protoMetadata.options?.messages?.['MyMessage']?.fields?.['bar']).toEqual({
      my_repeated_field_option: ['a', 'b'],
      my_repeated_int_field_option: [1, 300],
      my_repeated_message_option: [
        { hello: 'x', foo: [] },
        { hello: 'y', foo: [] },
      ],
    });
  });
});
